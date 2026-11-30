import "server-only";

import { Meilisearch } from "meilisearch";

import { env, integrations } from "@/env";
import type { SearchParams } from "@/lib/validation/vehicle";
import { PAGE_SIZE } from "@/lib/vehicle-options";
import type { VehicleCard } from "@/modules/vehicles/read-model";

import type { SearchResult } from "./types";

/** Document stored in the Meilisearch `vehicles` index. */
export type VehicleDocument = VehicleCard & {
  modelSlugFull: string;
  driveType: string;
  color: string | null;
  customsCleared: boolean;
  sellerType: "dealer" | "private";
  dealerSlug: string | null;
  publishedAtTs: number;
  rankTs: number;
  topUntilTs: number;
  featuredUntilTs: number;
  urgentUntilTs: number;
  viewsCount: number;
  description: string;
};

let client: Meilisearch | null | undefined;

export function getMeili(): Meilisearch | null {
  if (client !== undefined) return client;
  client = integrations.meilisearch
    ? new Meilisearch({ host: env.MEILISEARCH_HOST!, apiKey: env.MEILISEARCH_API_KEY })
    : null;
  return client;
}

export function vehiclesIndex() {
  const meili = getMeili();
  return meili ? meili.index<VehicleDocument>(env.MEILISEARCH_INDEX) : null;
}

export const INDEX_SETTINGS = {
  searchableAttributes: ["brandName", "modelName", "trim", "city", "description"],
  filterableAttributes: [
    "brandSlug",
    "modelSlug",
    "regionCode",
    "year",
    "priceUsd",
    "mileageKm",
    "fuelType",
    "transmission",
    "bodyType",
    "driveType",
    "condition",
    "color",
    "customsCleared",
    "creditAvailable",
    "exchangePossible",
    "sellerType",
    "dealerSlug",
    "topUntilTs",
    "featuredUntilTs",
  ],
  sortableAttributes: ["rankTs", "publishedAtTs", "priceUsd", "year", "mileageKm", "viewsCount", "topUntilTs"],
  rankingRules: ["sort", "words", "typo", "proximity", "attribute", "exactness"],
  typoTolerance: { enabled: true, minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 } },
  pagination: { maxTotalHits: 12000 },
};

export async function ensureIndexSettings() {
  const meili = getMeili();
  if (!meili) return;
  await meili
    .createIndex(env.MEILISEARCH_INDEX, { primaryKey: "id" })
    .waitTask()
    .catch(() => undefined);
  await vehiclesIndex()!.updateSettings(INDEX_SETTINGS).waitTask();
}

const quote = (v: string) => `"${v.replace(/["\\]/g, "")}"`;
const inList = (field: string, values: string[]) =>
  values.length ? `${field} IN [${values.map(quote).join(", ")}]` : null;

export function buildMeiliFilter(p: SearchParams): string[] {
  const filters: (string | null)[] = [
    p.brand ? `brandSlug = ${quote(p.brand)}` : null,
    p.model ? `modelSlug = ${quote(p.model)}` : null,
    p.region ? `regionCode = ${quote(p.region)}` : null,
    p.priceMin !== undefined ? `priceUsd >= ${p.priceMin}` : null,
    p.priceMax !== undefined ? `priceUsd <= ${p.priceMax}` : null,
    p.yearMin !== undefined ? `year >= ${p.yearMin}` : null,
    p.yearMax !== undefined ? `year <= ${p.yearMax}` : null,
    p.mileageMax !== undefined ? `mileageKm <= ${p.mileageMax}` : null,
    inList("fuelType", p.fuel),
    inList("transmission", p.transmission),
    inList("bodyType", p.body),
    inList("condition", p.condition),
    inList("driveType", p.drive),
    inList("color", p.color),
    p.seller ? `sellerType = ${quote(p.seller)}` : null,
    p.dealer ? `dealerSlug = ${quote(p.dealer)}` : null,
    p.credit ? "creditAvailable = true" : null,
    p.exchange ? "exchangePossible = true" : null,
    p.customs ? "customsCleared = true" : null,
  ];
  return filters.filter((f): f is string => Boolean(f));
}

function meiliSort(p: SearchParams): string[] {
  switch (p.sort) {
    case "price_asc":
      return ["priceUsd:asc"];
    case "price_desc":
      return ["priceUsd:desc"];
    case "year_desc":
      return ["year:desc"];
    case "mileage_asc":
      return ["mileageKm:asc"];
    case "popular":
      return ["viewsCount:desc"];
    default:
      // rankTs already includes the TOP boost (see documents.ts)
      return ["rankTs:desc"];
  }
}

export async function searchWithMeili(p: SearchParams, pageSize = PAGE_SIZE): Promise<SearchResult | null> {
  const index = vehiclesIndex();
  if (!index) return null;
  const res = await index.search(p.q ?? "", {
    filter: buildMeiliFilter(p),
    sort: meiliSort(p),
    hitsPerPage: pageSize,
    page: p.page,
  });
  const now = Date.now();
  const items: VehicleCard[] = res.hits.map((h) => ({
    id: h.id,
    number: h.number,
    slug: h.slug,
    brandName: h.brandName,
    brandSlug: h.brandSlug,
    modelName: h.modelName,
    modelSlug: h.modelSlug,
    trim: h.trim,
    year: h.year,
    mileageKm: h.mileageKm,
    price: h.price,
    currency: h.currency,
    priceUsd: h.priceUsd,
    fuelType: h.fuelType,
    transmission: h.transmission,
    bodyType: h.bodyType,
    condition: h.condition,
    engineVolume: h.engineVolume,
    regionCode: h.regionCode,
    city: h.city,
    coverImageUrl: h.coverImageUrl,
    imagesCount: h.imagesCount,
    isFeatured: h.featuredUntilTs > now,
    isTop: h.topUntilTs > now,
    isUrgent: h.urgentUntilTs > now,
    creditAvailable: h.creditAvailable,
    exchangePossible: h.exchangePossible,
    publishedAt: h.publishedAt,
    status: h.status,
    dealer: h.dealer,
  }));
  const total = res.totalHits ?? items.length;
  return {
    items,
    total,
    page: p.page,
    pageSize,
    totalPages: Math.max(1, res.totalPages ?? Math.ceil(total / pageSize)),
    engine: "meilisearch",
  };
}
