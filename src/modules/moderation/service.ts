import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { brands, moderationActions, moderationFlags, models, vehicles } from "@/db/schema";
import { vehiclePath } from "@/lib/slug";
import { logAudit } from "@/modules/audit/log";
import { notify } from "@/modules/notifications/service";
import { syncVehiclesToSearch } from "@/modules/search/documents";
import { getSettings } from "@/modules/settings/queries";
import { invalidateVehicleCaches, type InvalidationContext } from "@/modules/vehicles/cache";
import { AppError } from "@/server/errors";

async function loadForModeration(vehicleId: string) {
  const [row] = await db
    .select({
      id: vehicles.id,
      number: vehicles.number,
      ownerId: vehicles.ownerId,
      status: vehicles.status,
      year: vehicles.year,
      brandName: brands.name,
      modelName: models.name,
    })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .where(eq(vehicles.id, vehicleId))
    .limit(1);
  if (!row) throw new AppError("NOT_FOUND");
  return row;
}

/** Publishes a listing. `moderatorId = null` means automatic approval (trusted dealer). */
export async function approveVehicle(
  vehicleId: string,
  moderatorId: string | null,
  ctx: InvalidationContext = "action",
) {
  const v = await loadForModeration(vehicleId);
  if (!["pending", "rejected", "paused", "expired"].includes(v.status)) throw new AppError("INVALID_STATE");
  const settings = await getSettings();

  await db.transaction(async (tx) => {
    await tx
      .update(vehicles)
      .set({
        status: "active",
        rejectionReason: null,
        publishedAt: sql`coalesce(${vehicles.publishedAt}, now())`,
        expiresAt: sql`now() + make_interval(days => ${settings.listingExpiryDays})`,
        bumpedAt: sql`now()`,
      })
      .where(eq(vehicles.id, vehicleId));
    await tx.insert(moderationActions).values({ vehicleId, moderatorId, action: "approve" });
    await tx
      .update(moderationFlags)
      .set({ resolved: true })
      .where(and(eq(moderationFlags.vehicleId, vehicleId), eq(moderationFlags.resolved, false)));
    if (moderatorId) {
      await logAudit(
        { actorId: moderatorId, action: "vehicle.approve", entityType: "vehicle", entityId: v.number },
        tx,
      );
    }
  });

  await notify({
    userId: v.ownerId,
    type: "listing_approved",
    params: { title: `${v.brandName} ${v.modelName} ${v.year}` },
    link: vehiclePath(v),
    email: true,
  });
  await invalidateVehicleCaches([v.number], ctx);
  await syncVehiclesToSearch([v.id]);
}

export async function rejectVehicle(vehicleId: string, moderatorId: string, reason: string) {
  const v = await loadForModeration(vehicleId);
  if (!["pending", "active", "paused"].includes(v.status)) throw new AppError("INVALID_STATE");

  await db.transaction(async (tx) => {
    await tx.update(vehicles).set({ status: "rejected", rejectionReason: reason }).where(eq(vehicles.id, vehicleId));
    await tx.insert(moderationActions).values({ vehicleId, moderatorId, action: "reject", reason });
    await logAudit(
      {
        actorId: moderatorId,
        action: "vehicle.reject",
        entityType: "vehicle",
        entityId: v.number,
        metadata: { reason },
      },
      tx,
    );
  });

  await notify({
    userId: v.ownerId,
    type: "listing_rejected",
    params: { title: `${v.brandName} ${v.modelName} ${v.year}`, reason },
    link: "/kabinet/elonlar",
    email: true,
  });
  await invalidateVehicleCaches([v.number]);
  await syncVehiclesToSearch([v.id]);
}

/** Removes a listing for policy violations (kept for audit, hidden everywhere). */
export async function blockVehicle(vehicleId: string, moderatorId: string, reason: string) {
  const v = await loadForModeration(vehicleId);
  await db.transaction(async (tx) => {
    await tx
      .update(vehicles)
      .set({ status: "archived", deletedAt: sql`now()`, rejectionReason: reason })
      .where(eq(vehicles.id, vehicleId));
    await tx.insert(moderationActions).values({ vehicleId, moderatorId, action: "block", reason });
    await logAudit(
      {
        actorId: moderatorId,
        action: "vehicle.block",
        entityType: "vehicle",
        entityId: v.number,
        metadata: { reason },
      },
      tx,
    );
  });
  await notify({
    userId: v.ownerId,
    type: "listing_rejected",
    params: { title: `${v.brandName} ${v.modelName} ${v.year}`, reason },
    link: "/kabinet/elonlar",
    email: true,
  });
  await invalidateVehicleCaches([v.number]);
  await syncVehiclesToSearch([v.id]);
}
