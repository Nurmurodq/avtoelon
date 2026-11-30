import "server-only";

import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { withAnon } from "@/db";
import { brands, dealerships, models, publicProfiles, regions, vehicleImages, vehicles } from "@/db/schema";
import { cachedJson } from "@/server/cache";

import { activeCondition, selectCards, toCard, type VehicleCard } from "./read-model";

export const vehicleTag = (number: number) => `vehicle:${number}`;

export async function getFeaturedVehicles(limit = 12): Promise<VehicleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles", "featured");
  return cachedJson("vehicles", `featured:${limit}`, 120, () =>
    withAnon(async (tx) => {
      const rows = await selectCards(tx)
        .where(and(activeCondition, sql`${vehicles.featuredUntil} > now()`))
        .orderBy(desc(vehicles.featuredUntil))
        .limit(limit);
      return rows.map((r) => toCard(r));
    }),
  );
}

export async function getLatestVehicles(limit = 12): Promise<VehicleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles");
  return cachedJson("vehicles", `latest:${limit}`, 60, () =>
    withAnon(async (tx) => {
      const rows = await selectCards(tx).where(activeCondition).orderBy(desc(vehicles.publishedAt)).limit(limit);
      return rows.map((r) => toCard(r));
    }),
  );
}

export async function getPlatformCounters(): Promise<{ activeListings: number; dealers: number; sellers: number }> {
  "use cache";
  cacheLife("hours");
  cacheTag("vehicles");
  return cachedJson("stats", "counters", 600, () =>
    withAnon(async (tx) => {
      const [row] = await tx
        .select({
          activeListings: sql<number>`count(*)::int`,
          sellers: sql<number>`count(distinct ${vehicles.ownerId})::int`,
        })
        .from(vehicles)
        .where(activeCondition);
      const [dealerRow] = await tx
        .select({ dealers: sql<number>`count(*)::int` })
        .from(dealerships)
        .where(eq(dealerships.status, "verified"));
      return {
        activeListings: row?.activeListings ?? 0,
        sellers: row?.sellers ?? 0,
        dealers: dealerRow?.dealers ?? 0,
      };
    }),
  );
}

export type VehicleDetail = VehicleCard & {
  ownerId: string;
  driveType: string;
  paintCondition: string;
  powerHp: number | null;
  color: string | null;
  ownersCount: number | null;
  customsCleared: boolean;
  isNegotiable: boolean;
  description: string | null;
  features: string[];
  showPhone: boolean;
  viewsCount: number;
  favoritesCount: number;
  soldAt: string | null;
  expiresAt: string | null;
  regionName: { uz: string; ru: string; en: string } | null;
  images: { id: string; urlLg: string; urlSm: string; width: number; height: number; blurDataUrl: string | null }[];
  seller: {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    memberSince: string;
    lastSeenAt: string | null;
    activeListings: number;
  };
  dealership: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    address: string | null;
    phone: string;
  } | null;
};

/**
 * Public vehicle detail (active or sold listings only — enforced by RLS as the
 * anon role). Contact phone & VIN are deliberately not part of this model.
 */
export async function getVehicleByNumber(number: number): Promise<VehicleDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles", vehicleTag(number));

  return cachedJson("vehicles", `detail:${number}`, 120, () =>
    withAnon(async (tx) => {
      const [row] = await selectCards(tx)
        .where(and(eq(vehicles.number, number), sql`${vehicles.deletedAt} is null`))
        .limit(1);
      if (!row) return null;

      const [extra] = await tx
        .select({
          ownerId: vehicles.ownerId,
          driveType: vehicles.driveType,
          paintCondition: vehicles.paintCondition,
          powerHp: vehicles.powerHp,
          color: vehicles.color,
          ownersCount: vehicles.ownersCount,
          customsCleared: vehicles.customsCleared,
          isNegotiable: vehicles.isNegotiable,
          description: vehicles.description,
          features: vehicles.features,
          showPhone: vehicles.showPhone,
          viewsCount: vehicles.viewsCount,
          favoritesCount: vehicles.favoritesCount,
          soldAt: vehicles.soldAt,
          expiresAt: vehicles.expiresAt,
          dealershipId: vehicles.dealershipId,
          regionUz: regions.nameUz,
          regionRu: regions.nameRu,
          regionEn: regions.nameEn,
        })
        .from(vehicles)
        .leftJoin(regions, eq(regions.code, vehicles.regionCode))
        .where(eq(vehicles.id, row.id))
        .limit(1);
      if (!extra) return null;

      const [images, sellerRows, countRows, dealerRows] = await Promise.all([
        tx
          .select({
            id: vehicleImages.id,
            urlLg: vehicleImages.urlLg,
            urlSm: vehicleImages.urlSm,
            width: vehicleImages.width,
            height: vehicleImages.height,
            blurDataUrl: vehicleImages.blurDataUrl,
          })
          .from(vehicleImages)
          .where(eq(vehicleImages.vehicleId, row.id))
          .orderBy(asc(vehicleImages.position)),
        tx.select().from(publicProfiles).where(eq(publicProfiles.id, extra.ownerId)).limit(1),
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(vehicles)
          .where(and(eq(vehicles.ownerId, extra.ownerId), activeCondition)),
        extra.dealershipId
          ? tx
              .select({
                id: dealerships.id,
                slug: dealerships.slug,
                name: dealerships.name,
                logoUrl: dealerships.logoUrl,
                address: dealerships.address,
                phone: dealerships.phone,
              })
              .from(dealerships)
              .where(and(eq(dealerships.id, extra.dealershipId), eq(dealerships.status, "verified")))
              .limit(1)
          : Promise.resolve([]),
      ]);

      const seller = sellerRows[0];
      return {
        ...toCard(row),
        ownerId: extra.ownerId,
        driveType: extra.driveType,
        paintCondition: extra.paintCondition,
        powerHp: extra.powerHp,
        color: extra.color,
        ownersCount: extra.ownersCount,
        customsCleared: extra.customsCleared,
        isNegotiable: extra.isNegotiable,
        description: extra.description,
        features: extra.features,
        showPhone: extra.showPhone,
        viewsCount: extra.viewsCount,
        favoritesCount: extra.favoritesCount,
        soldAt: extra.soldAt?.toISOString() ?? null,
        expiresAt: extra.expiresAt?.toISOString() ?? null,
        regionName: extra.regionUz ? { uz: extra.regionUz, ru: extra.regionRu!, en: extra.regionEn! } : null,
        images,
        seller: {
          id: extra.ownerId,
          name: seller?.fullName ?? null,
          avatarUrl: seller?.avatarUrl ?? null,
          memberSince: (seller?.createdAt ?? new Date()).toISOString(),
          lastSeenAt: seller?.lastSeenAt?.toISOString() ?? null,
          activeListings: countRows[0]?.count ?? 0,
        },
        dealership: dealerRows[0] ?? null,
      } satisfies VehicleDetail;
    }),
  );
}

export async function getSimilarVehicles(
  vehicle: Pick<VehicleDetail, "id" | "brandSlug" | "modelSlug" | "priceUsd">,
  limit = 8,
) {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles");
  return withAnon(async (tx) => {
    const low = Math.round(vehicle.priceUsd * 0.65);
    const high = Math.round(vehicle.priceUsd * 1.35);
    const rows = await selectCards(tx)
      .where(
        and(
          activeCondition,
          ne(vehicles.id, vehicle.id),
          eq(brands.slug, vehicle.brandSlug),
          sql`(${models.slug} = ${vehicle.modelSlug} or ${vehicles.priceUsd} between ${low} and ${high})`,
        ),
      )
      .orderBy(sql`(${models.slug} = ${vehicle.modelSlug}) desc`, sql`abs(${vehicles.priceUsd} - ${vehicle.priceUsd})`)
      .limit(limit);
    return rows.map((r) => toCard(r));
  });
}

export async function getSellerVehicles(ownerId: string, excludeId: string, limit = 4) {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles");
  return withAnon(async (tx) => {
    const rows = await selectCards(tx)
      .where(and(activeCondition, eq(vehicles.ownerId, ownerId), ne(vehicles.id, excludeId)))
      .orderBy(desc(vehicles.publishedAt))
      .limit(limit);
    return rows.map((r) => toCard(r));
  });
}

/** Lightweight list for the sitemap. */
export async function getSitemapVehicles(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("vehicles");
  return withAnon(async (tx) => {
    const rows = await tx
      .select({
        number: vehicles.number,
        year: vehicles.year,
        brandName: brands.name,
        modelName: models.name,
        updatedAt: vehicles.updatedAt,
      })
      .from(vehicles)
      .innerJoin(brands, eq(brands.id, vehicles.brandId))
      .innerJoin(models, eq(models.id, vehicles.modelId))
      .where(activeCondition)
      .orderBy(desc(vehicles.publishedAt))
      .limit(45000);
    const { vehicleSlug } = await import("@/lib/slug");
    return rows.map((r) => ({ slug: vehicleSlug(r), updatedAt: r.updatedAt.toISOString() }));
  });
}
