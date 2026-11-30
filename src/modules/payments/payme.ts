import type { Payment } from "@/db/schema";

import type { PaymentsRepo } from "./types";

/**
 * Payme (Paycom) Merchant API — JSON-RPC 2.0 endpoint.
 * https://developer.help.paycom.uz/metody-merchant-api/
 */
export const PAYME_ERRORS = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INSUFFICIENT_PRIVILEGE: -32504,
  INTERNAL: -32400,
  INVALID_AMOUNT: -31001,
  TRANSACTION_NOT_FOUND: -31003,
  CANNOT_CANCEL: -31007,
  CANNOT_PERFORM: -31008,
  ORDER_NOT_FOUND: -31050,
  ORDER_UNAVAILABLE: -31051,
} as const;

/** Transactions not performed within 12 hours must be cancelled (reason 4). */
export const PAYME_TIMEOUT_MS = 12 * 60 * 60 * 1000;

const STATE = { CREATED: 1, PERFORMED: 2, CANCELLED: -1, CANCELLED_AFTER_PERFORM: -2 } as const;

type Localized = { uz: string; ru: string; en: string };
const MSG: Record<string, Localized> = {
  auth: { uz: "Ruxsat yo‘q", ru: "Недостаточно привилегий", en: "Insufficient privileges" },
  amount: { uz: "Noto‘g‘ri summa", ru: "Неверная сумма", en: "Invalid amount" },
  order: { uz: "Buyurtma topilmadi", ru: "Заказ не найден", en: "Order not found" },
  orderBusy: {
    uz: "Buyurtma to‘lanmoqda yoki yopilgan",
    ru: "Заказ уже оплачивается или закрыт",
    en: "Order is being paid or closed",
  },
  tx: { uz: "Tranzaksiya topilmadi", ru: "Транзакция не найдена", en: "Transaction not found" },
  perform: { uz: "Amalni bajarib bo‘lmaydi", ru: "Невозможно выполнить операцию", en: "Unable to perform operation" },
  cancel: {
    uz: "Buyurtma bajarilgan, bekor qilib bo‘lmaydi",
    ru: "Заказ выполнен, отмена невозможна",
    en: "Order fulfilled, cannot cancel",
  },
  method: { uz: "Metod topilmadi", ru: "Метод не найден", en: "Method not found" },
  parse: { uz: "So‘rov xato", ru: "Ошибка разбора запроса", en: "Parse error" },
};

export type PaymeRequest = {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: Record<string, unknown>;
};
export type PaymeResponse =
  | { jsonrpc: "2.0"; id: number | string | null; result: Record<string, unknown> }
  | { jsonrpc: "2.0"; id: number | string | null; error: { code: number; message: Localized; data?: string } };

class PaymeError extends Error {
  constructor(
    readonly code: number,
    readonly localized: Localized,
    readonly data?: string,
  ) {
    super(localized.en);
  }
}

export function verifyPaymeAuth(header: string | null, merchantKey: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  } catch {
    return false;
  }
  const expected = `Paycom:${merchantKey}`;
  if (decoded.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= decoded.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

const toTiyin = (uzs: number) => Math.round(uzs * 100);

function txView(p: Payment) {
  return {
    create_time: p.providerCreateTime ?? 0,
    perform_time: p.providerPerformTime ?? 0,
    cancel_time: p.providerCancelTime ?? 0,
    transaction: String(p.number),
    state: p.providerState ?? 0,
    reason: p.cancelReason ?? null,
  };
}

async function findOrder(repo: PaymentsRepo, params: Record<string, unknown>): Promise<Payment> {
  const account = (params.account ?? {}) as Record<string, unknown>;
  const orderNumber = Number(account.order_id);
  const payment = Number.isSafeInteger(orderNumber) ? await repo.findByNumber(orderNumber) : null;
  if (!payment || payment.provider !== "payme")
    throw new PaymeError(PAYME_ERRORS.ORDER_NOT_FOUND, MSG.order!, "order_id");
  return payment;
}

function assertAmount(payment: Payment, params: Record<string, unknown>) {
  if (Number(params.amount) !== toTiyin(payment.amountUzs)) {
    throw new PaymeError(PAYME_ERRORS.INVALID_AMOUNT, MSG.amount!);
  }
}

async function cancelForTimeout(repo: PaymentsRepo, payment: Payment, now: number) {
  await repo.update(payment.id, {
    providerState: STATE.CANCELLED,
    providerCancelTime: now,
    cancelReason: 4,
    status: "cancelled",
  });
}

export async function handlePaymeRequest(
  request: PaymeRequest,
  repo: PaymentsRepo,
  now: () => number = Date.now,
): Promise<PaymeResponse> {
  const id = request.id ?? null;
  const params = request.params ?? {};
  try {
    switch (request.method) {
      case "CheckPerformTransaction": {
        const payment = await findOrder(repo, params);
        if (payment.status !== "pending")
          throw new PaymeError(PAYME_ERRORS.ORDER_UNAVAILABLE, MSG.orderBusy!, "order_id");
        assertAmount(payment, params);
        return { jsonrpc: "2.0", id, result: { allow: true } };
      }

      case "CreateTransaction": {
        const txId = String(params.id ?? "");
        const existing = txId ? await repo.findByProviderTx("payme", txId) : null;
        if (existing) {
          if (existing.providerState !== STATE.CREATED) throw new PaymeError(PAYME_ERRORS.CANNOT_PERFORM, MSG.perform!);
          if (now() - (existing.providerCreateTime ?? 0) > PAYME_TIMEOUT_MS) {
            await cancelForTimeout(repo, existing, now());
            throw new PaymeError(PAYME_ERRORS.CANNOT_PERFORM, MSG.perform!);
          }
          return {
            jsonrpc: "2.0",
            id,
            result: {
              create_time: existing.providerCreateTime,
              transaction: String(existing.number),
              state: STATE.CREATED,
            },
          };
        }

        const payment = await findOrder(repo, params);
        assertAmount(payment, params);
        if (payment.status !== "pending" || (payment.providerTransactionId && payment.providerTransactionId !== txId)) {
          throw new PaymeError(PAYME_ERRORS.ORDER_UNAVAILABLE, MSG.orderBusy!, "order_id");
        }
        const createTime = Number(params.time ?? now());
        await repo.update(payment.id, {
          providerTransactionId: txId,
          providerState: STATE.CREATED,
          providerCreateTime: createTime,
          status: "processing",
        });
        return {
          jsonrpc: "2.0",
          id,
          result: { create_time: createTime, transaction: String(payment.number), state: STATE.CREATED },
        };
      }

      case "PerformTransaction": {
        const payment = await repo.findByProviderTx("payme", String(params.id ?? ""));
        if (!payment) throw new PaymeError(PAYME_ERRORS.TRANSACTION_NOT_FOUND, MSG.tx!);
        if (payment.providerState === STATE.PERFORMED) {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              transaction: String(payment.number),
              perform_time: payment.providerPerformTime,
              state: STATE.PERFORMED,
            },
          };
        }
        if (payment.providerState !== STATE.CREATED) throw new PaymeError(PAYME_ERRORS.CANNOT_PERFORM, MSG.perform!);
        if (now() - (payment.providerCreateTime ?? 0) > PAYME_TIMEOUT_MS) {
          await cancelForTimeout(repo, payment, now());
          throw new PaymeError(PAYME_ERRORS.CANNOT_PERFORM, MSG.perform!);
        }
        const performTime = now();
        await repo.update(payment.id, { providerState: STATE.PERFORMED, providerPerformTime: performTime });
        await repo.fulfil(payment.id);
        return {
          jsonrpc: "2.0",
          id,
          result: { transaction: String(payment.number), perform_time: performTime, state: STATE.PERFORMED },
        };
      }

      case "CancelTransaction": {
        const payment = await repo.findByProviderTx("payme", String(params.id ?? ""));
        if (!payment) throw new PaymeError(PAYME_ERRORS.TRANSACTION_NOT_FOUND, MSG.tx!);
        if (payment.providerState === STATE.CREATED) {
          const cancelTime = now();
          await repo.update(payment.id, {
            providerState: STATE.CANCELLED,
            providerCancelTime: cancelTime,
            cancelReason: Number(params.reason ?? 0) || null,
            status: "cancelled",
          });
          return {
            jsonrpc: "2.0",
            id,
            result: { transaction: String(payment.number), cancel_time: cancelTime, state: STATE.CANCELLED },
          };
        }
        if (payment.providerState === STATE.PERFORMED) {
          // The promotion has already been delivered — refunds are handled manually by support.
          throw new PaymeError(PAYME_ERRORS.CANNOT_CANCEL, MSG.cancel!);
        }
        return {
          jsonrpc: "2.0",
          id,
          result: {
            transaction: String(payment.number),
            cancel_time: payment.providerCancelTime,
            state: payment.providerState,
          },
        };
      }

      case "CheckTransaction": {
        const payment = await repo.findByProviderTx("payme", String(params.id ?? ""));
        if (!payment) throw new PaymeError(PAYME_ERRORS.TRANSACTION_NOT_FOUND, MSG.tx!);
        return { jsonrpc: "2.0", id, result: txView(payment) };
      }

      case "GetStatement": {
        const list = await repo.listByProviderCreateTime("payme", Number(params.from ?? 0), Number(params.to ?? 0));
        return {
          jsonrpc: "2.0",
          id,
          result: {
            transactions: list.map((p) => ({
              id: p.providerTransactionId,
              time: p.providerCreateTime,
              amount: toTiyin(p.amountUzs),
              account: { order_id: String(p.number) },
              ...txView(p),
            })),
          },
        };
      }

      default:
        throw new PaymeError(PAYME_ERRORS.METHOD_NOT_FOUND, MSG.method!, request.method);
    }
  } catch (error) {
    if (error instanceof PaymeError) {
      return { jsonrpc: "2.0", id, error: { code: error.code, message: error.localized, data: error.data } };
    }
    console.error("[payme] internal error", error);
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: PAYME_ERRORS.INTERNAL,
        message: { uz: "Ichki xato", ru: "Внутренняя ошибка", en: "Internal error" },
      },
    };
  }
}

export function paymeErrorResponse(id: PaymeRequest["id"], code: number, key: keyof typeof MSG): PaymeResponse {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message: MSG[key]! } };
}

export function buildPaymeCheckoutUrl(opts: {
  checkoutUrl: string;
  merchantId: string;
  orderNumber: number;
  amountUzs: number;
  returnUrl: string;
  locale: string;
}): string {
  const lang = opts.locale === "ru" ? "ru" : opts.locale === "en" ? "en" : "uz";
  const payload = `m=${opts.merchantId};ac.order_id=${opts.orderNumber};a=${toTiyin(opts.amountUzs)};c=${opts.returnUrl};l=${lang}`;
  return `${opts.checkoutUrl.replace(/\/$/, "")}/${Buffer.from(payload).toString("base64")}`;
}
