import "server-only";

import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { moderationFlags, vehicleImages, vehicles, type Vehicle } from "@/db/schema";
import { containsContactInfo } from "@/lib/validation/common";
import { AppError } from "@/server/errors";

export type FlagKind = "possible_duplicate" | "vin_duplicate" | "banned_words" | "price_anomaly" | "contact_in_text";
export type DetectedFlag = { kind: FlagKind; details: Record<string, unknown> };

/** Owner-scoped fingerprint: same owner + model + year + mileage bucket = duplicate. */
export function listingFingerprint(v: Pick<Vehicle, "ownerId" | "brandId" | "modelId" | "year" | "mileageKm">) {
  const mileageBucket = Math.floor((v.mileageKm ?? 0) / 10_000);
  return `${v.ownerId}:${v.brandId}:${v.modelId}:${v.year}:${mileageBucket}`;
}

export function findBannedWords(text: string, bannedWords: string[]): string[] {
  const lower = text.toLowerCase();
  return bannedWords.filter((w) => w && lower.includes(w.toLowerCase()));
}

const LIVE_STATUSES = ["active", "pending", "paused"] as const;

/**
 * Runs anti-fraud checks before a listing enters moderation.
 *  - Hard block: the same owner already has a live listing with the same VIN or fingerprint.
 *  - Soft flags (manual review): VIN reused by another seller, near-identical photos
 *    (perceptual hash), banned words, contact details in text, suspiciously low price.
 */
export async function detectListingIssues(vehicle: Vehicle, bannedWords: string[]): Promise<DetectedFlag[]> {
  const flags: DetectedFlag[] = [];
  const fingerprint = listingFingerprint(vehicle);

  const sameOwner = await db
    .select({ id: vehicles.id, number: vehicles.number })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.ownerId, vehicle.ownerId),
        ne(vehicles.id, vehicle.id),
        inArray(vehicles.status, [...LIVE_STATUSES]),
        sql`${vehicles.deletedAt} is null`,
        vehicle.vin
          ? sql`(${vehicles.fingerprint} = ${fingerprint} or ${vehicles.vin} = ${vehicle.vin})`
          : eq(vehicles.fingerprint, fingerprint),
      ),
    )
    .limit(1);
  if (sameOwner[0]) {
    throw new AppError("DUPLICATE_LISTING", `Duplicate of listing ${sameOwner[0].number}`);
  }

  if (vehicle.vin) {
    const vinMatches = await db
      .select({ id: vehicles.id, number: vehicles.number })
      .from(vehicles)
      .where(
        and(
          eq(vehicles.vin, vehicle.vin),
          ne(vehicles.ownerId, vehicle.ownerId),
          inArray(vehicles.status, [...LIVE_STATUSES]),
          sql`${vehicles.deletedAt} is null`,
        ),
      )
      .limit(5);
    if (vinMatches.length) {
      flags.push({ kind: "vin_duplicate", details: { listings: vinMatches.map((m) => m.number) } });
    }
  }

  const hashes = await db
    .select({ dhash: vehicleImages.dhash })
    .from(vehicleImages)
    .where(and(eq(vehicleImages.vehicleId, vehicle.id), isNotNull(vehicleImages.dhash)));
  if (hashes.length) {
    const list = hashes.map((h) => h.dhash!.toString());
    const similar = await db.execute<{ vehicle_id: string; owner_id: string; distance: number }>(
      sql`select * from public.find_similar_vehicle_images(${`{${list.join(",")}}`}::bigint[], ${vehicle.ownerId}::uuid, 5)`,
    );
    const matches = Array.from(similar);
    if (matches.length) {
      flags.push({
        kind: "possible_duplicate",
        details: { vehicles: matches.map((m) => ({ id: m.vehicle_id, distance: m.distance })) },
      });
    }
  }

  const text = `${vehicle.trim ?? ""} ${vehicle.description ?? ""}`;
  const banned = findBannedWords(text, bannedWords);
  if (banned.length) flags.push({ kind: "banned_words", details: { words: banned } });
  if (vehicle.description && containsContactInfo(vehicle.description)) {
    flags.push({ kind: "contact_in_text", details: {} });
  }

  if (vehicle.priceUsd) {
    const [stats] = await db
      .select({
        median: sql<number | null>`percentile_cont(0.5) within group (order by ${vehicles.priceUsd})`,
        samples: sql<number>`count(*)::int`,
      })
      .from(vehicles)
      .where(
        and(
          eq(vehicles.modelId, vehicle.modelId),
          sql`${vehicles.year} between ${vehicle.year - 1} and ${vehicle.year + 1}`,
          eq(vehicles.status, "active"),
          ne(vehicles.id, vehicle.id),
        ),
      );
    if (stats && stats.samples >= 3 && stats.median && vehicle.priceUsd < stats.median * 0.4) {
      flags.push({ kind: "price_anomaly", details: { median: Math.round(stats.median), price: vehicle.priceUsd } });
    }
  }

  return flags;
}

export async function saveFlags(vehicleId: string, flags: DetectedFlag[]) {
  await db
    .update(moderationFlags)
    .set({ resolved: true })
    .where(and(eq(moderationFlags.vehicleId, vehicleId), eq(moderationFlags.resolved, false)));
  if (flags.length) {
    await db.insert(moderationFlags).values(flags.map((f) => ({ vehicleId, kind: f.kind, details: f.details })));
  }
}
