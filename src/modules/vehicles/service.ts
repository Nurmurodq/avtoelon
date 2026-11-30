import "server-only";

import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";

import { db, withUser } from "@/db";
import { vehicleImages, vehicles, type Vehicle, type VehicleStatus } from "@/db/schema";
import { toUsd } from "@/lib/format";
import type { VehicleBasics, VehiclePricing, VehicleSpecs } from "@/lib/validation/vehicle";
import { approveVehicle } from "@/modules/moderation/service";
import { syncVehiclesToSearch } from "@/modules/search/documents";
import { getSettings } from "@/modules/settings/queries";
import type { SessionUser } from "@/server/auth";
import { AppError } from "@/server/errors";

import { invalidateVehicleCaches, type InvalidationContext } from "./cache";
import { detectListingIssues, listingFingerprint, saveFlags } from "./duplicates";

export const MIN_IMAGES_TO_SUBMIT = 1;
const LIVE_STATUSES: VehicleStatus[] = ["active", "pending", "paused"];

/** Loads a listing owned by the user (privileged read, explicit ownership check). */
export async function getOwnedVehicle(userId: string, vehicleId: string): Promise<Vehicle> {
  const [row] = await db
    .select()
    .from(vehicles)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.ownerId, userId), sql`${vehicles.deletedAt} is null`))
    .limit(1);
  if (!row) throw new AppError("NOT_FOUND");
  return row;
}

async function afterListingChange(vehicle: Pick<Vehicle, "id" | "number">, ctx: InvalidationContext = "action") {
  await invalidateVehicleCaches([vehicle.number], ctx);
  await syncVehiclesToSearch([vehicle.id]);
}

/* -------------------------------------------------------------------------- */
/*                               Draft workflow                               */
/* -------------------------------------------------------------------------- */

export async function saveBasics(user: SessionUser, vehicleId: string | null, data: VehicleBasics) {
  if (!vehicleId) {
    const [created] = await withUser(user.id, (tx) =>
      tx
        .insert(vehicles)
        .values({
          ownerId: user.id,
          brandId: data.brandId,
          modelId: data.modelId,
          year: data.year,
          trim: data.trim,
          bodyType: data.bodyType,
          condition: data.condition,
          status: "draft",
          contactPhone: user.phone,
        })
        .returning({ id: vehicles.id, number: vehicles.number }),
    );
    return created!;
  }

  const existing = await getOwnedVehicle(user.id, vehicleId);
  await withUser(user.id, (tx) =>
    tx
      .update(vehicles)
      .set({
        brandId: data.brandId,
        modelId: data.modelId,
        year: data.year,
        trim: data.trim,
        bodyType: data.bodyType,
        condition: data.condition,
      })
      .where(eq(vehicles.id, vehicleId)),
  );
  if (existing.status !== "draft") await afterListingChange(existing);
  return { id: existing.id, number: existing.number };
}

export async function saveSpecs(user: SessionUser, vehicleId: string, data: VehicleSpecs) {
  const existing = await getOwnedVehicle(user.id, vehicleId);
  await withUser(user.id, (tx) =>
    tx
      .update(vehicles)
      .set({
        fuelType: data.fuelType,
        transmission: data.transmission,
        driveType: data.driveType,
        engineVolume: data.fuelType === "electric" ? null : data.engineVolume,
        powerHp: data.powerHp,
        mileageKm: data.mileageKm,
        color: data.color,
        paintCondition: data.paintCondition,
        ownersCount: data.ownersCount,
        vin: data.vin,
        customsCleared: data.customsCleared,
        features: data.features,
      })
      .where(eq(vehicles.id, vehicleId)),
  );
  if (existing.status !== "draft") await afterListingChange(existing);
  return { id: existing.id, number: existing.number };
}

export async function savePricing(user: SessionUser, vehicleId: string, data: VehiclePricing) {
  const existing = await getOwnedVehicle(user.id, vehicleId);
  const settings = await getSettings();
  const dealershipId =
    data.asDealership && user.dealership?.status === "verified" ? user.dealership.id : null;

  await withUser(user.id, (tx) =>
    tx
      .update(vehicles)
      .set({
        price: data.price,
        currency: data.currency,
        priceUsd: toUsd(data.price, data.currency, settings.usdUzsRate),
        isNegotiable: data.isNegotiable,
        exchangePossible: data.exchangePossible,
        creditAvailable: data.creditAvailable,
        description: data.description,
        regionCode: data.regionCode,
        city: data.city,
        contactPhone: data.contactPhone,
        showPhone: data.showPhone,
        dealershipId,
      })
      .where(eq(vehicles.id, vehicleId)),
  );
  if (existing.status !== "draft") await afterListingChange(existing);
  return { id: existing.id, number: existing.number };
}

const REQUIRED_FOR_SUBMIT: (keyof Vehicle)[] = [
  "price",
  "priceUsd",
  "fuelType",
  "transmission",
  "color",
  "regionCode",
  "contactPhone",
];

export async function countLiveListings(userId: string, excludeId?: string) {
  const [row] = await db
    .select({ value: count() })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.ownerId, userId),
        inArray(vehicles.status, LIVE_STATUSES),
        sql`${vehicles.deletedAt} is null`,
        excludeId ? ne(vehicles.id, excludeId) : undefined,
      ),
    );
  return row?.value ?? 0;
}

/** Sends a draft / rejected / expired listing to moderation (or auto-publishes trusted dealers). */
export async function submitVehicle(user: SessionUser, vehicleId: string) {
  const vehicle = await getOwnedVehicle(user.id, vehicleId);

  if (vehicle.status === "active" || vehicle.status === "paused" || vehicle.status === "pending") {
    return { status: vehicle.status, number: vehicle.number };
  }
  if (!["draft", "rejected", "expired"].includes(vehicle.status)) {
    throw new AppError("INVALID_STATE");
  }

  const missing = REQUIRED_FOR_SUBMIT.filter((k) => vehicle[k] === null || vehicle[k] === undefined);
  if (missing.length) {
    throw new AppError("VALIDATION", "Listing is incomplete", {
      fields: Object.fromEntries(missing.map((k) => [k, ["required"]])),
    });
  }

  const [images] = await db
    .select({ value: count() })
    .from(vehicleImages)
    .where(eq(vehicleImages.vehicleId, vehicle.id));
  if ((images?.value ?? 0) < MIN_IMAGES_TO_SUBMIT) {
    throw new AppError("VALIDATION", "At least one photo is required", { fields: { images: ["min_images"] } });
  }

  const settings = await getSettings();
  const isDealerListing = Boolean(vehicle.dealershipId && user.dealership?.status === "verified");
  const limit = isDealerListing ? settings.maxActiveListingsDealer : settings.maxActiveListingsUser;
  if ((await countLiveListings(user.id, vehicle.id)) >= limit) {
    throw new AppError("LIMIT_REACHED");
  }

  const flags = await detectListingIssues(vehicle, settings.bannedWords);

  await db
    .update(vehicles)
    .set({ fingerprint: listingFingerprint(vehicle) })
    .where(eq(vehicles.id, vehicle.id));

  // Status change goes through RLS + the workflow guard trigger.
  await withUser(user.id, (tx) =>
    tx.update(vehicles).set({ status: "pending" }).where(eq(vehicles.id, vehicle.id)),
  );
  await saveFlags(vehicle.id, flags);

  if (isDealerListing && settings.autoApproveVerifiedDealers && flags.length === 0) {
    await approveVehicle(vehicle.id, null);
    return { status: "active" as const, number: vehicle.number };
  }

  await afterListingChange(vehicle);
  return { status: "pending" as const, number: vehicle.number };
}

/* -------------------------------------------------------------------------- */
/*                         Owner listing management                           */
/* -------------------------------------------------------------------------- */

const TARGET_STATUS = {
  pause: "paused",
  resume: "active",
  sold: "sold",
  delete: "archived",
} as const satisfies Record<string, VehicleStatus>;

export type ListingCommand = keyof typeof TARGET_STATUS;

export async function changeListingStatus(user: SessionUser, vehicleId: string, command: ListingCommand) {
  const vehicle = await getOwnedVehicle(user.id, vehicleId);
  const target = TARGET_STATUS[command];
  try {
    await withUser(user.id, (tx) =>
      tx.update(vehicles).set({ status: target }).where(eq(vehicles.id, vehicle.id)),
    );
  } catch (error) {
    const code = ((error as { cause?: { code?: string } }).cause ?? (error as { code?: string }))?.code;
    if (code === "42501") throw new AppError("INVALID_STATE", undefined, { cause: error });
    throw error;
  }
  await afterListingChange(vehicle);
  return { status: target };
}

/* -------------------------------------------------------------------------- */
/*                                   Images                                   */
/* -------------------------------------------------------------------------- */

/** Recomputes the denormalised cover image + image count after any image change. */
export async function refreshImageSummary(vehicleId: string) {
  const images = await db
    .select({ urlSm: vehicleImages.urlSm })
    .from(vehicleImages)
    .where(eq(vehicleImages.vehicleId, vehicleId))
    .orderBy(asc(vehicleImages.position), asc(vehicleImages.createdAt));
  await db
    .update(vehicles)
    .set({ coverImageUrl: images[0]?.urlSm ?? null, imagesCount: images.length })
    .where(eq(vehicles.id, vehicleId));
}

/** Photo changes on a live listing send it back to moderation. */
export async function requireRemoderation(user: SessionUser, vehicle: Vehicle) {
  if (vehicle.status === "active" || vehicle.status === "paused") {
    await withUser(user.id, (tx) =>
      tx.update(vehicles).set({ status: "pending" }).where(eq(vehicles.id, vehicle.id)),
    );
  }
  if (vehicle.status !== "draft") await afterListingChange(vehicle);
}

export async function reorderImages(user: SessionUser, vehicleId: string, orderedIds: string[]) {
  const vehicle = await getOwnedVehicle(user.id, vehicleId);
  await withUser(user.id, async (tx) => {
    for (const [index, id] of orderedIds.entries()) {
      await tx
        .update(vehicleImages)
        .set({ position: index })
        .where(and(eq(vehicleImages.id, id), eq(vehicleImages.vehicleId, vehicle.id)));
    }
  });
  await refreshImageSummary(vehicle.id);
  if (vehicle.status !== "draft") await afterListingChange(vehicle);
}
