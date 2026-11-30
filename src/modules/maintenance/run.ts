import "server-only";

import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { brands, models, payments, vehiclePromotions, vehicles } from "@/db/schema";
import { notify } from "@/modules/notifications/service";
import { reindexAllVehicles, syncVehiclesToSearch } from "@/modules/search/documents";
import { invalidateVehicleCaches } from "@/modules/vehicles/cache";

/** Periodic housekeeping, idempotent and safe to run concurrently with traffic. */
export async function runMaintenance(options: { reindex?: boolean } = {}) {
  // 1) Expire listings past their publication window.
  const expired = await db
    .update(vehicles)
    .set({ status: "expired" })
    .where(and(eq(vehicles.status, "active"), lt(vehicles.expiresAt, sql`now()`)))
    .returning({
      id: vehicles.id,
      number: vehicles.number,
      ownerId: vehicles.ownerId,
      brandId: vehicles.brandId,
      modelId: vehicles.modelId,
      year: vehicles.year,
    });

  if (expired.length) {
    const names = await db
      .select({ id: models.id, model: models.name, brand: brands.name })
      .from(models)
      .innerJoin(brands, eq(brands.id, models.brandId))
      .where(inArray(models.id, [...new Set(expired.map((v) => v.modelId))]));
    for (const v of expired) {
      const n = names.find((x) => x.id === v.modelId);
      await notify({
        userId: v.ownerId,
        type: "listing_expired",
        params: { title: `${n?.brand ?? ""} ${n?.model ?? ""} ${v.year}`.trim() },
        link: "/kabinet/elonlar?tab=inactive",
        email: true,
      });
    }
    await invalidateVehicleCaches(
      expired.map((v) => v.number),
      "route",
    );
    await syncVehiclesToSearch(expired.map((v) => v.id));
  }

  // 2) Promotions that ended: notify once, refresh ranking.
  const ended = await db
    .update(vehiclePromotions)
    .set({ endNotifiedAt: sql`now()` })
    .where(
      and(
        lt(vehiclePromotions.endsAt, sql`now()`),
        isNull(vehiclePromotions.endNotifiedAt),
        eq(vehiclePromotions.source, "purchase"),
      ),
    )
    .returning({ vehicleId: vehiclePromotions.vehicleId });
  if (ended.length) {
    const ids = [...new Set(ended.map((e) => e.vehicleId))];
    const rows = await db
      .select({
        id: vehicles.id,
        number: vehicles.number,
        ownerId: vehicles.ownerId,
        year: vehicles.year,
        brand: brands.name,
        model: models.name,
      })
      .from(vehicles)
      .innerJoin(brands, eq(brands.id, vehicles.brandId))
      .innerJoin(models, eq(models.id, vehicles.modelId))
      .where(inArray(vehicles.id, ids));
    for (const v of rows) {
      await notify({
        userId: v.ownerId,
        type: "promotion_ended",
        params: { title: `${v.brand} ${v.model} ${v.year}` },
        link: `/kabinet/elonlar/${v.id}/reklama`,
      });
    }
    await invalidateVehicleCaches(
      rows.map((r) => r.number),
      "route",
    );
    await syncVehiclesToSearch(ids);
  }

  // 3) Abandoned checkouts.
  const cancelled = await db
    .update(payments)
    .set({ status: "cancelled" })
    .where(and(eq(payments.status, "pending"), lt(payments.createdAt, sql`now() - interval '24 hours'`)))
    .returning({ id: payments.id });

  const reindexed = options.reindex ? await reindexAllVehicles() : null;

  return {
    expired: expired.length,
    promotionsEnded: ended.length,
    paymentsCancelled: cancelled.length,
    reindexed: reindexed?.indexed ?? null,
  };
}
