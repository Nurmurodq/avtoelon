import "server-only";

import { and, between, eq, sql } from "drizzle-orm";

import { db, withUser, type DbExecutor } from "@/db";
import {
  brands,
  models,
  payments,
  promotionPlans,
  vehiclePromotions,
  vehicles,
  type Payment,
  type PaymentProvider,
  type PromotionType,
} from "@/db/schema";
import { env, integrations } from "@/env";
import { routing } from "@/i18n/routing";
import { logAudit } from "@/modules/audit/log";
import { notify } from "@/modules/notifications/service";
import { syncVehiclesToSearch } from "@/modules/search/documents";
import { invalidateVehicleCaches, type InvalidationContext } from "@/modules/vehicles/cache";
import type { SessionUser } from "@/server/auth";
import { AppError } from "@/server/errors";

import { buildClickCheckoutUrl } from "./click";
import { buildPaymeCheckoutUrl } from "./payme";
import type { PaymentsRepo } from "./types";

const PROMO_COLUMN = {
  featured: vehicles.featuredUntil,
  top: vehicles.topUntil,
  urgent: vehicles.urgentUntil,
} as const;

/**
 * Activates (or extends) a promotion on a listing. Durations stack: buying
 * TOP twice adds the days to the current end date.
 */
export async function applyPromotion(
  opts: {
    vehicleId: string;
    type: PromotionType;
    days: number;
    source: "purchase" | "admin";
    planId?: string | null;
    paymentId?: string | null;
    createdBy?: string | null;
  },
  executor: DbExecutor = db,
) {
  const column = PROMO_COLUMN[opts.type];
  const [updated] = await executor
    .update(vehicles)
    .set({
      [opts.type === "featured" ? "featuredUntil" : opts.type === "top" ? "topUntil" : "urgentUntil"]:
        sql`greatest(coalesce(${column}, now()), now()) + make_interval(days => ${opts.days})`,
      ...(opts.type === "top" ? { bumpedAt: sql`now()` } : {}),
    })
    .where(eq(vehicles.id, opts.vehicleId))
    .returning({ endsAt: column, number: vehicles.number, ownerId: vehicles.ownerId });
  if (!updated) throw new AppError("NOT_FOUND");

  await executor.insert(vehiclePromotions).values({
    vehicleId: opts.vehicleId,
    planId: opts.planId ?? null,
    type: opts.type,
    source: opts.source,
    paymentId: opts.paymentId ?? null,
    createdBy: opts.createdBy ?? null,
    endsAt: updated.endsAt!,
  });
  return updated;
}

/** Marks a payment as paid and delivers the purchase exactly once. */
export async function fulfilPayment(paymentId: string, ctx: InvalidationContext = "route") {
  const result = await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update").limit(1);
    if (!payment) throw new AppError("NOT_FOUND");
    if (payment.status === "paid") return null; // idempotent

    await tx
      .update(payments)
      .set({ status: "paid", paidAt: sql`now()` })
      .where(eq(payments.id, paymentId));

    if (!payment.planId || !payment.vehicleId) return { payment, promo: null };
    const [plan] = await tx.select().from(promotionPlans).where(eq(promotionPlans.id, payment.planId)).limit(1);
    if (!plan) return { payment, promo: null };

    const promo = await applyPromotion(
      {
        vehicleId: payment.vehicleId,
        type: plan.type,
        days: plan.durationDays,
        source: "purchase",
        planId: plan.id,
        paymentId: payment.id,
      },
      tx,
    );
    return { payment, promo, plan };
  });

  if (!result) return;
  await notify({
    userId: result.payment.userId,
    type: "payment_succeeded",
    params: { amount: result.payment.amountUzs.toLocaleString("ru-RU"), number: result.payment.number },
    link: "/kabinet/tolovlar",
    email: true,
  });
  if (result.promo) {
    await invalidateVehicleCaches([result.promo.number], ctx);
    await syncVehiclesToSearch([result.payment.vehicleId!]);
  }
}

export const paymentsRepo: PaymentsRepo = {
  async findByNumber(number) {
    const [row] = await db.select().from(payments).where(eq(payments.number, number)).limit(1);
    return row ?? null;
  },
  async findByProviderTx(provider, txId) {
    const [row] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.provider, provider), eq(payments.providerTransactionId, txId)))
      .limit(1);
    return row ?? null;
  },
  async update(id, patch) {
    await db.update(payments).set(patch).where(eq(payments.id, id));
  },
  async fulfil(id) {
    await fulfilPayment(id, "route");
  },
  async listByProviderCreateTime(provider, from, to) {
    return db
      .select()
      .from(payments)
      .where(and(eq(payments.provider, provider), between(payments.providerCreateTime, from, to)))
      .orderBy(payments.providerCreateTime);
  },
};

export function availableProviders(): PaymentProvider[] {
  const list: PaymentProvider[] = [];
  if (integrations.click) list.push("click");
  if (integrations.payme) list.push("payme");
  return list;
}

/** Creates a pending payment for a promotion plan and returns the provider checkout URL. */
export async function createPromotionCheckout(
  user: SessionUser,
  input: { vehicleId: string; planId: string; provider: PaymentProvider; locale: string },
): Promise<{ paymentId: string; redirectUrl: string }> {
  if (!availableProviders().includes(input.provider)) throw new AppError("PAYMENT_UNAVAILABLE");

  const [vehicle] = await db
    .select({
      id: vehicles.id,
      status: vehicles.status,
      ownerId: vehicles.ownerId,
      brand: brands.name,
      model: models.name,
      year: vehicles.year,
    })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .where(eq(vehicles.id, input.vehicleId))
    .limit(1);
  if (!vehicle || vehicle.ownerId !== user.id) throw new AppError("NOT_FOUND");
  if (vehicle.status !== "active") throw new AppError("INVALID_STATE");

  const [plan] = await db
    .select()
    .from(promotionPlans)
    .where(and(eq(promotionPlans.id, input.planId), eq(promotionPlans.isActive, true)))
    .limit(1);
  if (!plan) throw new AppError("NOT_FOUND");

  const [payment] = await withUser(user.id, (tx) =>
    tx
      .insert(payments)
      .values({
        userId: user.id,
        provider: input.provider,
        amountUzs: plan.priceUzs,
        planId: plan.id,
        vehicleId: vehicle.id,
        description: `${plan.name.uz}: ${vehicle.brand} ${vehicle.model} ${vehicle.year}`,
      })
      .returning({ id: payments.id, number: payments.number }),
  );
  if (!payment) throw new AppError("INTERNAL");

  const localePrefix = input.locale === routing.defaultLocale ? "" : `/${input.locale}`;
  const returnUrl = `${env.NEXT_PUBLIC_SITE_URL}${localePrefix}/kabinet/tolovlar?payment=${payment.id}`;

  const redirectUrl =
    input.provider === "click"
      ? buildClickCheckoutUrl({
          serviceId: env.CLICK_SERVICE_ID!,
          merchantId: env.CLICK_MERCHANT_ID!,
          merchantUserId: env.CLICK_MERCHANT_USER_ID,
          amount: plan.priceUzs,
          orderNumber: payment.number,
          returnUrl,
        })
      : buildPaymeCheckoutUrl({
          checkoutUrl: env.PAYME_CHECKOUT_URL,
          merchantId: env.PAYME_MERCHANT_ID!,
          orderNumber: payment.number,
          amountUzs: plan.priceUzs,
          returnUrl,
          locale: input.locale,
        });

  return { paymentId: payment.id, redirectUrl };
}

/** Admin: manually feature / promote a listing without payment. */
export async function grantPromotion(adminId: string, vehicleId: string, type: PromotionType, days: number) {
  const promo = await applyPromotion({ vehicleId, type, days, source: "admin", createdBy: adminId });
  await logAudit({
    actorId: adminId,
    action: "promotion.grant",
    entityType: "vehicle",
    entityId: promo.number,
    metadata: { type, days },
  });
  await invalidateVehicleCaches([promo.number]);
  await syncVehiclesToSearch([vehicleId]);
}

/** Admin: stop a promotion immediately. */
export async function revokePromotion(adminId: string, vehicleId: string, type: PromotionType) {
  const field = type === "featured" ? "featuredUntil" : type === "top" ? "topUntil" : "urgentUntil";
  const [row] = await db
    .update(vehicles)
    .set({ [field]: null })
    .where(eq(vehicles.id, vehicleId))
    .returning({ number: vehicles.number });
  if (!row) throw new AppError("NOT_FOUND");
  await db
    .update(vehiclePromotions)
    .set({ endsAt: sql`now()` })
    .where(
      and(
        eq(vehiclePromotions.vehicleId, vehicleId),
        eq(vehiclePromotions.type, type),
        sql`${vehiclePromotions.endsAt} > now()`,
      ),
    );
  await logAudit({
    actorId: adminId,
    action: "promotion.revoke",
    entityType: "vehicle",
    entityId: row.number,
    metadata: { type },
  });
  await invalidateVehicleCaches([row.number]);
  await syncVehiclesToSearch([vehicleId]);
}

export type { Payment };
