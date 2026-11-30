import "server-only";

import { and, eq, inArray, sql, type SQL } from "drizzle-orm";

import type { Transaction } from "@/db";
import { brands, dealerships, models, vehicles } from "@/db/schema";
import type { BodyType, Currency, FuelType, TransmissionType, VehicleCondition, VehicleStatus } from "@/db/schema";
import { vehicleSlug } from "@/lib/slug";

/** Compact listing representation used by cards, grids and search results. */
export type VehicleCard = {
  id: string;
  number: number;
  slug: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trim: string | null;
  year: number;
  mileageKm: number;
  price: number;
  currency: Currency;
  priceUsd: number;
  fuelType: FuelType | null;
  transmission: TransmissionType | null;
  bodyType: BodyType;
  condition: VehicleCondition;
  engineVolume: number | null;
  regionCode: string | null;
  city: string | null;
  coverImageUrl: string | null;
  imagesCount: number;
  isFeatured: boolean;
  isTop: boolean;
  isUrgent: boolean;
  creditAvailable: boolean;
  exchangePossible: boolean;
  publishedAt: string | null;
  status: VehicleStatus;
  dealer: { name: string; slug: string } | null;
};

export const cardColumns = {
  id: vehicles.id,
  number: vehicles.number,
  brandName: brands.name,
  brandSlug: brands.slug,
  modelName: models.name,
  modelSlug: models.slug,
  trim: vehicles.trim,
  year: vehicles.year,
  mileageKm: vehicles.mileageKm,
  price: vehicles.price,
  currency: vehicles.currency,
  priceUsd: vehicles.priceUsd,
  fuelType: vehicles.fuelType,
  transmission: vehicles.transmission,
  bodyType: vehicles.bodyType,
  condition: vehicles.condition,
  engineVolume: vehicles.engineVolume,
  regionCode: vehicles.regionCode,
  city: vehicles.city,
  coverImageUrl: vehicles.coverImageUrl,
  imagesCount: vehicles.imagesCount,
  featuredUntil: vehicles.featuredUntil,
  topUntil: vehicles.topUntil,
  urgentUntil: vehicles.urgentUntil,
  creditAvailable: vehicles.creditAvailable,
  exchangePossible: vehicles.exchangePossible,
  publishedAt: vehicles.publishedAt,
  status: vehicles.status,
  dealershipName: dealerships.name,
  dealershipSlug: dealerships.slug,
  dealershipStatus: dealerships.status,
};

type CardRow = {
  [K in keyof typeof cardColumns]: (typeof cardColumns)[K]["_"]["data"] | null;
};

const isLive = (d: Date | null | undefined, now: number) => Boolean(d && d.getTime() > now);

export function toCard(row: CardRow, now = Date.now()): VehicleCard {
  return {
    id: row.id!,
    number: row.number!,
    slug: vehicleSlug({ brandName: row.brandName!, modelName: row.modelName!, year: row.year!, number: row.number! }),
    brandName: row.brandName!,
    brandSlug: row.brandSlug!,
    modelName: row.modelName!,
    modelSlug: row.modelSlug!,
    trim: row.trim ?? null,
    year: row.year!,
    mileageKm: row.mileageKm ?? 0,
    price: row.price ?? 0,
    currency: row.currency ?? "USD",
    priceUsd: row.priceUsd ?? 0,
    fuelType: row.fuelType ?? null,
    transmission: row.transmission ?? null,
    bodyType: row.bodyType!,
    condition: row.condition ?? "used",
    engineVolume: row.engineVolume ?? null,
    regionCode: row.regionCode ?? null,
    city: row.city ?? null,
    coverImageUrl: row.coverImageUrl ?? null,
    imagesCount: row.imagesCount ?? 0,
    isFeatured: isLive(row.featuredUntil, now),
    isTop: isLive(row.topUntil, now),
    isUrgent: isLive(row.urgentUntil, now),
    creditAvailable: Boolean(row.creditAvailable),
    exchangePossible: Boolean(row.exchangePossible),
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    status: row.status ?? "active",
    dealer:
      row.dealershipName && row.dealershipSlug && row.dealershipStatus === "verified"
        ? { name: row.dealershipName, slug: row.dealershipSlug }
        : null,
  };
}

export const activeCondition = sql`${vehicles.status} = 'active' and ${vehicles.deletedAt} is null`;

/** Base card query with the joins every listing grid needs. */
export function selectCards(tx: Transaction) {
  return tx
    .select(cardColumns)
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .leftJoin(dealerships, eq(dealerships.id, vehicles.dealershipId));
}

export async function cardsByIds(tx: Transaction, ids: string[]): Promise<VehicleCard[]> {
  if (ids.length === 0) return [];
  const rows = await selectCards(tx).where(inArray(vehicles.id, ids));
  const byId = new Map(rows.map((r) => [r.id, toCard(r)]));
  return ids.map((id) => byId.get(id)).filter((c): c is VehicleCard => Boolean(c));
}

export function andAll(conditions: (SQL | undefined)[]): SQL | undefined {
  const list = conditions.filter((c): c is SQL => Boolean(c));
  return list.length ? and(...list) : undefined;
}
