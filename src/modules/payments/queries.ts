import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db, withAnon, withUser } from "@/db";
import { payments, promotionPlans, type LocalizedText, type PromotionType } from "@/db/schema";

export type PlanView = {
  id: string;
  code: string;
  type: PromotionType;
  name: LocalizedText;
  description: LocalizedText;
  durationDays: number;
  priceUzs: number;
};

export async function getActivePlans(): Promise<PlanView[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("plans");
  return withAnon((tx) =>
    tx
      .select({
        id: promotionPlans.id,
        code: promotionPlans.code,
        type: promotionPlans.type,
        name: promotionPlans.name,
        description: promotionPlans.description,
        durationDays: promotionPlans.durationDays,
        priceUzs: promotionPlans.priceUzs,
      })
      .from(promotionPlans)
      .where(eq(promotionPlans.isActive, true))
      .orderBy(asc(promotionPlans.sortOrder)),
  );
}

export async function getMyPayments(userId: string) {
  return withUser(userId, (tx) =>
    tx
      .select({
        id: payments.id,
        number: payments.number,
        provider: payments.provider,
        status: payments.status,
        amountUzs: payments.amountUzs,
        description: payments.description,
        createdAt: payments.createdAt,
        paidAt: payments.paidAt,
      })
      .from(payments)
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt))
      .limit(100),
  );
}

export async function getAllPlansForAdmin() {
  return db.select().from(promotionPlans).orderBy(asc(promotionPlans.sortOrder));
}
