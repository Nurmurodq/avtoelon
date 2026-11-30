import { createHash } from "node:crypto";

import type { PaymentsRepo } from "./types";

/**
 * Click.uz "Shop API" (merchant prepare / complete callbacks).
 * https://docs.click.uz/click-api-request/
 */
export const CLICK_ERRORS = {
  SUCCESS: 0,
  SIGN_CHECK_FAILED: -1,
  INCORRECT_AMOUNT: -2,
  ACTION_NOT_FOUND: -3,
  ALREADY_PAID: -4,
  ORDER_NOT_FOUND: -5,
  TRANSACTION_NOT_FOUND: -6,
  FAILED_TO_UPDATE: -7,
  BAD_REQUEST: -8,
  TRANSACTION_CANCELLED: -9,
} as const;

export type ClickParams = {
  click_trans_id: string;
  service_id: string;
  click_paydoc_id?: string;
  merchant_trans_id: string;
  merchant_prepare_id?: string;
  amount: string;
  action: string;
  error: string;
  error_note?: string;
  sign_time: string;
  sign_string: string;
};

export type ClickResponse = {
  click_trans_id: string | number;
  merchant_trans_id: string;
  merchant_prepare_id?: number;
  merchant_confirm_id?: number;
  error: number;
  error_note: string;
};

export function clickSignature(p: ClickParams, secretKey: string): string {
  const prepareId = p.action === "1" ? (p.merchant_prepare_id ?? "") : "";
  const raw = `${p.click_trans_id}${p.service_id}${secretKey}${p.merchant_trans_id}${prepareId}${p.amount}${p.action}${p.sign_time}`;
  return createHash("md5").update(raw).digest("hex");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleClickRequest(
  params: Partial<ClickParams>,
  config: { serviceId: string; secretKey: string },
  repo: PaymentsRepo,
): Promise<ClickResponse> {
  const respond = (error: number, error_note: string, extra: Partial<ClickResponse> = {}): ClickResponse => ({
    click_trans_id: params.click_trans_id ?? "",
    merchant_trans_id: params.merchant_trans_id ?? "",
    error,
    error_note,
    ...extra,
  });

  const required: (keyof ClickParams)[] = [
    "click_trans_id",
    "service_id",
    "merchant_trans_id",
    "amount",
    "action",
    "sign_time",
    "sign_string",
  ];
  if (required.some((k) => params[k] === undefined || params[k] === "")) {
    return respond(CLICK_ERRORS.BAD_REQUEST, "Missing parameters");
  }
  const p = params as ClickParams;

  if (p.service_id !== config.serviceId) return respond(CLICK_ERRORS.BAD_REQUEST, "Unknown service");
  if (!safeEqual(clickSignature(p, config.secretKey), p.sign_string.toLowerCase())) {
    return respond(CLICK_ERRORS.SIGN_CHECK_FAILED, "SIGN CHECK FAILED!");
  }
  if (p.action !== "0" && p.action !== "1") return respond(CLICK_ERRORS.ACTION_NOT_FOUND, "Action not found");

  const orderNumber = Number(p.merchant_trans_id);
  const payment = Number.isSafeInteger(orderNumber) ? await repo.findByNumber(orderNumber) : null;
  if (!payment || payment.provider !== "click") return respond(CLICK_ERRORS.ORDER_NOT_FOUND, "Order not found");

  if (payment.status === "paid") return respond(CLICK_ERRORS.ALREADY_PAID, "Already paid");
  if (payment.status === "cancelled" || payment.status === "failed") {
    return respond(CLICK_ERRORS.TRANSACTION_CANCELLED, "Transaction cancelled");
  }
  if (Math.abs(Number(p.amount) - payment.amountUzs) > 0.01) {
    return respond(CLICK_ERRORS.INCORRECT_AMOUNT, "Incorrect parameter amount");
  }

  if (p.action === "0") {
    if (payment.providerTransactionId && payment.providerTransactionId !== p.click_trans_id) {
      return respond(CLICK_ERRORS.TRANSACTION_NOT_FOUND, "Order is being paid by another transaction");
    }
    await repo.update(payment.id, {
      status: "processing",
      providerTransactionId: p.click_trans_id,
      metadata: { ...payment.metadata, clickPaydocId: p.click_paydoc_id ?? null },
    });
    return respond(CLICK_ERRORS.SUCCESS, "Success", { merchant_prepare_id: payment.number });
  }

  // action === "1" (complete)
  if (Number(p.merchant_prepare_id) !== payment.number || payment.providerTransactionId !== p.click_trans_id) {
    return respond(CLICK_ERRORS.TRANSACTION_NOT_FOUND, "Transaction does not exist");
  }
  if (Number(p.error) < 0) {
    await repo.update(payment.id, { status: "cancelled", metadata: { ...payment.metadata, clickError: p.error_note } });
    return respond(CLICK_ERRORS.TRANSACTION_CANCELLED, "Transaction cancelled");
  }
  try {
    await repo.fulfil(payment.id);
  } catch {
    return respond(CLICK_ERRORS.FAILED_TO_UPDATE, "Failed to update user");
  }
  return respond(CLICK_ERRORS.SUCCESS, "Success", { merchant_confirm_id: payment.number });
}

export function buildClickCheckoutUrl(opts: {
  serviceId: string;
  merchantId: string;
  merchantUserId?: string;
  amount: number;
  orderNumber: number;
  returnUrl: string;
}): string {
  const url = new URL("https://my.click.uz/services/pay");
  url.searchParams.set("service_id", opts.serviceId);
  url.searchParams.set("merchant_id", opts.merchantId);
  if (opts.merchantUserId) url.searchParams.set("merchant_user_id", opts.merchantUserId);
  url.searchParams.set("amount", opts.amount.toFixed(2));
  url.searchParams.set("transaction_param", String(opts.orderNumber));
  url.searchParams.set("return_url", opts.returnUrl);
  return url.toString();
}
