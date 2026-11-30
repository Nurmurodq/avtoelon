import "server-only";

import { asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import { withAnon } from "@/db";
import { brands, dealerships, models, vehicles } from "@/db/schema";
import type { SearchParams } from "@/lib/validation/vehicle";
import { PAGE_SIZE } from "@/lib/vehicle-options";
import { activeCondition, andAll, cardColumns, toCard } from "@/modules/vehicles/read-model";

import type { SearchResult } from "./types";

/** Builds a safe prefix tsquery ("cob nex" → "cob:* & nex:*"). */
export function buildPrefixTsQuery(q: string | undefined): string | null {
  if (!q) return null;
  const tokens = q
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((t) => t.length > 0)
    .slice(0, 6);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `${t}:*`).join(" & ");
}

export function buildFilters(params: SearchParams): SQL | undefined {
  const tsQuery = buildPrefixTsQuery(params.q);
  return andAll([
    activeCondition,
    params.brand ? eq(brands.slug, params.brand) : undefined,
    params.model ? eq(models.slug, params.model) : undefined,
    params.region ? eq(vehicles.regionCode, params.region) : undefined,
    params.priceMin !== undefined ? sql`${vehicles.priceUsd} >= ${params.priceMin}` : undefined,
    params.priceMax !== undefined ? sql`${vehicles.priceUsd} <= ${params.priceMax}` : undefined,
    params.yearMin !== undefined ? sql`${vehicles.year} >= ${params.yearMin}` : undefined,
    params.yearMax !== undefined ? sql`${vehicles.year} <= ${params.yearMax}` : undefined,
    params.mileageMax !== undefined ? sql`${vehicles.mileageKm} <= ${params.mileageMax}` : undefined,
    params.fuel.length ? inArray(vehicles.fuelType, params.fuel as never[]) : undefined,
    params.transmission.length ? inArray(vehicles.transmission, params.transmission as never[]) : undefined,
    params.body.length ? inArray(vehicles.bodyType, params.body as never[]) : undefined,
    params.condition.length ? inArray(vehicles.condition, params.condition as never[]) : undefined,
    params.drive.length ? inArray(vehicles.driveType, params.drive as never[]) : undefined,
    params.color.length ? inArray(vehicles.color, params.color) : undefined,
    params.seller === "dealer" ? sql`${dealerships.status} = 'verified'` : undefined,
    params.seller === "private" ? sql`${vehicles.dealershipId} is null` : undefined,
    params.dealer ? eq(dealerships.slug, params.dealer) : undefined,
    params.credit ? eq(vehicles.creditAvailable, true) : undefined,
    params.exchange ? eq(vehicles.exchangePossible, true) : undefined,
    params.customs ? eq(vehicles.customsCleared, true) : undefined,
    tsQuery ? sql`${vehicles.searchVector} @@ to_tsquery('simple', ${tsQuery})` : undefined,
  ]);
}

function orderBy(params: SearchParams): SQL[] {
  const topFirst = sql`(${vehicles.topUntil} is not null and ${vehicles.topUntil} > now()) desc`;
  switch (params.sort) {
    case "price_asc":
      return [asc(vehicles.priceUsd), desc(vehicles.publishedAt)];
    case "price_desc":
      return [desc(vehicles.priceUsd), desc(vehicles.publishedAt)];
    case "year_desc":
      return [desc(vehicles.year), desc(vehicles.publishedAt)];
    case "mileage_asc":
      return [asc(vehicles.mileageKm), desc(vehicles.publishedAt)];
    case "popular":
      return [desc(vehicles.viewsCount), desc(vehicles.publishedAt)];
    default: {
      const tsQuery = buildPrefixTsQuery(params.q);
      const relevance = tsQuery
        ? [sql`ts_rank(${vehicles.searchVector}, to_tsquery('simple', ${tsQuery})) desc`]
        : [];
      return [
        topFirst,
        ...relevance,
        sql`coalesce(${vehicles.bumpedAt}, ${vehicles.publishedAt}) desc nulls last`,
      ];
    }
  }
}

export async function searchWithPostgres(params: SearchParams, pageSize = PAGE_SIZE): Promise<SearchResult> {
  const where = buildFilters(params);
  const offset = (params.page - 1) * pageSize;

  return withAnon(async (tx) => {
    const base = () =>
      tx
        .select(cardColumns)
        .from(vehicles)
        .innerJoin(brands, eq(brands.id, vehicles.brandId))
        .innerJoin(models, eq(models.id, vehicles.modelId))
        .leftJoin(dealerships, eq(dealerships.id, vehicles.dealershipId));

    const [rows, [countRow]] = await Promise.all([
      base()
        .where(where)
        .orderBy(...orderBy(params))
        .limit(pageSize)
        .offset(offset),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(vehicles)
        .innerJoin(brands, eq(brands.id, vehicles.brandId))
        .innerJoin(models, eq(models.id, vehicles.modelId))
        .leftJoin(dealerships, eq(dealerships.id, vehicles.dealershipId))
        .where(where),
    ]);

    const total = countRow?.total ?? 0;
    const now = Date.now();
    return {
      items: rows.map((r) => toCard(r, now)),
      total,
      page: params.page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      engine: "postgres",
    };
  });
}
