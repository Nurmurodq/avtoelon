import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import type { Payment } from "@/db/schema";
import {
  buildClickCheckoutUrl,
  CLICK_ERRORS,
  clickSignature,
  handleClickRequest,
  type ClickParams,
} from "@/modules/payments/click";
import {
  buildPaymeCheckoutUrl,
  handlePaymeRequest,
  PAYME_ERRORS,
  PAYME_TIMEOUT_MS,
  verifyPaymeAuth,
} from "@/modules/payments/payme";
import type { PaymentsRepo } from "@/modules/payments/types";

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    number: 500001,
    userId: "user-1",
    provider: "click",
    status: "pending",
    amountUzs: 49000,
    planId: "plan-1",
    vehicleId: "veh-1",
    description: "VIP",
    providerTransactionId: null,
    providerState: null,
    providerCreateTime: null,
    providerPerformTime: null,
    providerCancelTime: null,
    cancelReason: null,
    metadata: {},
    paidAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

class MemoryRepo implements PaymentsRepo {
  fulfilled: string[] = [];
  constructor(public payments: Payment[]) {}
  async findByNumber(n: number) {
    return this.payments.find((p) => p.number === n) ?? null;
  }
  async findByProviderTx(provider: Payment["provider"], tx: string) {
    return this.payments.find((p) => p.provider === provider && p.providerTransactionId === tx) ?? null;
  }
  async update(id: string, patch: Partial<Payment>) {
    const p = this.payments.find((x) => x.id === id)!;
    Object.assign(p, patch);
  }
  async fulfil(id: string) {
    this.fulfilled.push(id);
    await this.update(id, { status: "paid", paidAt: new Date() });
  }
  async listByProviderCreateTime(provider: Payment["provider"], from: number, to: number) {
    return this.payments.filter(
      (p) => p.provider === provider && (p.providerCreateTime ?? 0) >= from && (p.providerCreateTime ?? 0) <= to,
    );
  }
}

/* ------------------------------------------------------------------ Click */

const CLICK = { serviceId: "1234", secretKey: "s3cr3t" };

function clickParams(action: "0" | "1", extra: Partial<ClickParams> = {}): ClickParams {
  const p: ClickParams = {
    click_trans_id: "777",
    service_id: CLICK.serviceId,
    click_paydoc_id: "888",
    merchant_trans_id: "500001",
    amount: "49000.00",
    action,
    error: "0",
    error_note: "Success",
    sign_time: "2026-11-30 12:00:00",
    sign_string: "",
    ...(action === "1" ? { merchant_prepare_id: "500001" } : {}),
    ...extra,
  };
  p.sign_string = clickSignature(p, CLICK.secretKey);
  return p;
}

describe("Click Shop API", () => {
  let repo: MemoryRepo;
  beforeEach(() => {
    repo = new MemoryRepo([makePayment()]);
  });

  it("computes the documented md5 signature", () => {
    const p = clickParams("0");
    const raw = `${p.click_trans_id}${p.service_id}${CLICK.secretKey}${p.merchant_trans_id}${p.amount}${p.action}${p.sign_time}`;
    expect(p.sign_string).toBe(createHash("md5").update(raw).digest("hex"));
  });

  it("rejects a forged signature", async () => {
    const res = await handleClickRequest({ ...clickParams("0"), sign_string: "deadbeef" }, CLICK, repo);
    expect(res.error).toBe(CLICK_ERRORS.SIGN_CHECK_FAILED);
  });

  it("rejects wrong amount and unknown order", async () => {
    expect((await handleClickRequest(clickParams("0", { amount: "1000.00" }), CLICK, repo)).error).toBe(
      CLICK_ERRORS.INCORRECT_AMOUNT,
    );
    expect((await handleClickRequest(clickParams("0", { merchant_trans_id: "999999" }), CLICK, repo)).error).toBe(
      CLICK_ERRORS.ORDER_NOT_FOUND,
    );
  });

  it("runs prepare → complete and fulfils exactly once", async () => {
    const prepare = await handleClickRequest(clickParams("0"), CLICK, repo);
    expect(prepare).toMatchObject({ error: 0, merchant_prepare_id: 500001 });
    expect(repo.payments[0]!.status).toBe("processing");

    const complete = await handleClickRequest(clickParams("1"), CLICK, repo);
    expect(complete).toMatchObject({ error: 0, merchant_confirm_id: 500001 });
    expect(repo.fulfilled).toEqual(["pay-1"]);

    const again = await handleClickRequest(clickParams("1"), CLICK, repo);
    expect(again.error).toBe(CLICK_ERRORS.ALREADY_PAID);
    expect(repo.fulfilled).toHaveLength(1);
  });

  it("cancels when Click reports an error on complete", async () => {
    await handleClickRequest(clickParams("0"), CLICK, repo);
    const res = await handleClickRequest(clickParams("1", { error: "-5017" }), CLICK, repo);
    expect(res.error).toBe(CLICK_ERRORS.TRANSACTION_CANCELLED);
    expect(repo.payments[0]!.status).toBe("cancelled");
    expect(repo.fulfilled).toHaveLength(0);
  });

  it("builds checkout URL", () => {
    const url = new URL(
      buildClickCheckoutUrl({
        serviceId: "1",
        merchantId: "2",
        amount: 49000,
        orderNumber: 500001,
        returnUrl: "https://a.uz/r",
      }),
    );
    expect(url.searchParams.get("transaction_param")).toBe("500001");
    expect(url.searchParams.get("amount")).toBe("49000.00");
  });
});

/* ------------------------------------------------------------------ Payme */

describe("Payme Merchant API", () => {
  let repo: MemoryRepo;
  const now = 1_800_000_000_000;
  beforeEach(() => {
    repo = new MemoryRepo([makePayment({ provider: "payme" })]);
  });
  const call = (method: string, params: Record<string, unknown>, at = now) =>
    handlePaymeRequest({ jsonrpc: "2.0", id: 1, method, params }, repo, () => at);

  it("verifies Basic auth", () => {
    const header = `Basic ${Buffer.from("Paycom:key123").toString("base64")}`;
    expect(verifyPaymeAuth(header, "key123")).toBe(true);
    expect(verifyPaymeAuth(header, "other")).toBe(false);
    expect(verifyPaymeAuth(null, "key123")).toBe(false);
  });

  it("checks amounts in tiyin", async () => {
    const ok = await call("CheckPerformTransaction", { amount: 4_900_000, account: { order_id: "500001" } });
    expect(ok).toMatchObject({ result: { allow: true } });
    const bad = await call("CheckPerformTransaction", { amount: 49000, account: { order_id: "500001" } });
    expect(bad).toMatchObject({ error: { code: PAYME_ERRORS.INVALID_AMOUNT } });
    const missing = await call("CheckPerformTransaction", { amount: 4_900_000, account: { order_id: "1" } });
    expect(missing).toMatchObject({ error: { code: PAYME_ERRORS.ORDER_NOT_FOUND } });
  });

  it("handles the full create → perform lifecycle idempotently", async () => {
    const create = await call("CreateTransaction", {
      id: "tx-1",
      time: now,
      amount: 4_900_000,
      account: { order_id: "500001" },
    });
    expect(create).toMatchObject({ result: { state: 1, create_time: now } });
    // repeated create with same id returns the same transaction
    expect(
      await call("CreateTransaction", { id: "tx-1", time: now, amount: 4_900_000, account: { order_id: "500001" } }),
    ).toMatchObject({ result: { state: 1 } });
    // a second transaction for the same order is refused
    expect(
      await call("CreateTransaction", { id: "tx-2", time: now, amount: 4_900_000, account: { order_id: "500001" } }),
    ).toMatchObject({
      error: { code: PAYME_ERRORS.ORDER_UNAVAILABLE },
    });

    const perform = await call("PerformTransaction", { id: "tx-1" }, now + 1000);
    expect(perform).toMatchObject({ result: { state: 2, perform_time: now + 1000 } });
    expect(repo.fulfilled).toEqual(["pay-1"]);
    expect(await call("PerformTransaction", { id: "tx-1" }, now + 5000)).toMatchObject({
      result: { state: 2, perform_time: now + 1000 },
    });
    expect(repo.fulfilled).toHaveLength(1);

    expect(await call("CancelTransaction", { id: "tx-1", reason: 5 })).toMatchObject({
      error: { code: PAYME_ERRORS.CANNOT_CANCEL },
    });
    expect(await call("CheckTransaction", { id: "tx-1" })).toMatchObject({
      result: { state: 2, transaction: "500001" },
    });
  });

  it("cancels created transactions and times out stale ones", async () => {
    await call("CreateTransaction", { id: "tx-1", time: now, amount: 4_900_000, account: { order_id: "500001" } });
    const late = await call("PerformTransaction", { id: "tx-1" }, now + PAYME_TIMEOUT_MS + 1);
    expect(late).toMatchObject({ error: { code: PAYME_ERRORS.CANNOT_PERFORM } });
    expect(repo.payments[0]).toMatchObject({ providerState: -1, cancelReason: 4, status: "cancelled" });
  });

  it("returns statement and unknown-method errors", async () => {
    await call("CreateTransaction", { id: "tx-1", time: now, amount: 4_900_000, account: { order_id: "500001" } });
    const st = await call("GetStatement", { from: now - 1, to: now + 1 });
    expect(st).toMatchObject({
      result: { transactions: [{ id: "tx-1", amount: 4_900_000, account: { order_id: "500001" } }] },
    });
    expect(await call("Hack", {})).toMatchObject({ error: { code: PAYME_ERRORS.METHOD_NOT_FOUND } });
  });

  it("builds base64 checkout URL", () => {
    const url = buildPaymeCheckoutUrl({
      checkoutUrl: "https://checkout.paycom.uz",
      merchantId: "m1",
      orderNumber: 500001,
      amountUzs: 49000,
      returnUrl: "https://a.uz/r",
      locale: "ru",
    });
    const decoded = Buffer.from(url.split("/").pop()!, "base64").toString();
    expect(decoded).toBe("m=m1;ac.order_id=500001;a=4900000;c=https://a.uz/r;l=ru");
  });
});
