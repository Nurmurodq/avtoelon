import "server-only";

import { asc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { withAnon } from "@/db";
import { brands, models, regions, vehicles } from "@/db/schema";

export type CatalogModel = { id: number; slug: string; name: string; isPopular: boolean; defaultBodyType: string | null };
export type CatalogBrand = {
  id: number;
  slug: string;
  name: string;
  country: string | null;
  isPopular: boolean;
  models: CatalogModel[];
};
export type RegionOption = { code: string; nameUz: string; nameRu: string; nameEn: string };

export async function getCatalog(): Promise<CatalogBrand[]> {
  "use cache";
  cacheLife("days");
  cacheTag("catalog");

  return withAnon(async (tx) => {
    const [brandRows, modelRows] = await Promise.all([
      tx
        .select({
          id: brands.id,
          slug: brands.slug,
          name: brands.name,
          country: brands.country,
          isPopular: brands.isPopular,
        })
        .from(brands)
        .orderBy(asc(brands.sortOrder), asc(brands.name)),
      tx
        .select({
          id: models.id,
          brandId: models.brandId,
          slug: models.slug,
          name: models.name,
          isPopular: models.isPopular,
          defaultBodyType: models.defaultBodyType,
        })
        .from(models)
        .orderBy(asc(models.sortOrder), asc(models.name)),
    ]);
    return brandRows.map((b) => ({
      ...b,
      models: modelRows
        .filter((m) => m.brandId === b.id)
        .map(({ brandId: _brandId, ...m }) => m),
    }));
  });
}

export async function getRegions(): Promise<RegionOption[]> {
  "use cache";
  cacheLife("weeks");
  cacheTag("catalog");
  return withAnon((tx) =>
    tx
      .select({ code: regions.code, nameUz: regions.nameUz, nameRu: regions.nameRu, nameEn: regions.nameEn })
      .from(regions)
      .orderBy(asc(regions.sortOrder)),
  );
}

export function regionName(region: RegionOption | undefined, locale: string): string {
  if (!region) return "";
  return locale === "ru" ? region.nameRu : locale === "en" ? region.nameEn : region.nameUz;
}

/** Active listing counts per brand (homepage brand grid). */
export async function getBrandCounts(): Promise<Record<number, number>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles");
  const rows = await withAnon((tx) =>
    tx
      .select({ brandId: vehicles.brandId, count: sql<number>`count(*)::int` })
      .from(vehicles)
      .where(sql`${vehicles.status} = 'active' and ${vehicles.deletedAt} is null`)
      .groupBy(vehicles.brandId),
  );
  return Object.fromEntries(rows.map((r) => [r.brandId, r.count]));
}

export async function getBrandBySlug(slug: string) {
  const catalog = await getCatalog();
  return catalog.find((b) => b.slug === slug) ?? null;
}

export async function getModelById(modelId: number) {
  const rows = await withAnon((tx) =>
    tx.select({ id: models.id, brandId: models.brandId }).from(models).where(eq(models.id, modelId)).limit(1),
  );
  return rows[0] ?? null;
}
