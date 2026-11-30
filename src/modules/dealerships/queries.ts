import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db, withAnon } from "@/db";
import { dealerships, regions, vehicles } from "@/db/schema";

export type DealerSummary = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  city: string | null;
  regionCode: string;
  regionName: { uz: string; ru: string; en: string };
  vehiclesCount: number;
  verifiedAt: string | null;
};

const activeCount = sql<number>`(
  select count(*)::int from public.vehicles v
   where v.dealership_id = ${dealerships.id} and v.status = 'active' and v.deleted_at is null)`;

export async function getVerifiedDealers(): Promise<DealerSummary[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("dealers");
  return withAnon(async (tx) => {
    const rows = await tx
      .select({
        id: dealerships.id,
        slug: dealerships.slug,
        name: dealerships.name,
        description: dealerships.description,
        logoUrl: dealerships.logoUrl,
        coverUrl: dealerships.coverUrl,
        city: dealerships.city,
        regionCode: dealerships.regionCode,
        nameUz: regions.nameUz,
        nameRu: regions.nameRu,
        nameEn: regions.nameEn,
        vehiclesCount: activeCount,
        verifiedAt: dealerships.verifiedAt,
      })
      .from(dealerships)
      .innerJoin(regions, eq(regions.code, dealerships.regionCode))
      .where(eq(dealerships.status, "verified"))
      .orderBy(sql`${activeCount} desc`, asc(dealerships.name));
    return rows.map(({ nameUz, nameRu, nameEn, verifiedAt, ...r }) => ({
      ...r,
      regionName: { uz: nameUz, ru: nameRu, en: nameEn },
      verifiedAt: verifiedAt?.toISOString() ?? null,
    }));
  });
}

export type DealerProfile = DealerSummary & {
  phone: string;
  email: string | null;
  website: string | null;
  telegram: string | null;
  address: string | null;
  workingHours: string | null;
  createdAt: string;
};

export async function getDealerBySlug(slug: string): Promise<DealerProfile | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("dealers", `dealer:${slug}`);
  return withAnon(async (tx) => {
    const [row] = await tx
      .select({
        id: dealerships.id,
        slug: dealerships.slug,
        name: dealerships.name,
        description: dealerships.description,
        logoUrl: dealerships.logoUrl,
        coverUrl: dealerships.coverUrl,
        city: dealerships.city,
        regionCode: dealerships.regionCode,
        nameUz: regions.nameUz,
        nameRu: regions.nameRu,
        nameEn: regions.nameEn,
        vehiclesCount: activeCount,
        verifiedAt: dealerships.verifiedAt,
        phone: dealerships.phone,
        email: dealerships.email,
        website: dealerships.website,
        telegram: dealerships.telegram,
        address: dealerships.address,
        workingHours: dealerships.workingHours,
        createdAt: dealerships.createdAt,
      })
      .from(dealerships)
      .innerJoin(regions, eq(regions.code, dealerships.regionCode))
      .where(and(eq(dealerships.slug, slug), eq(dealerships.status, "verified")))
      .limit(1);
    if (!row) return null;
    const { nameUz, nameRu, nameEn, verifiedAt, createdAt, ...rest } = row;
    return {
      ...rest,
      regionName: { uz: nameUz, ru: nameRu, en: nameEn },
      verifiedAt: verifiedAt?.toISOString() ?? null,
      createdAt: createdAt.toISOString(),
    };
  });
}

/** The current user's dealership including private fields (privileged read scoped by owner). */
export async function getOwnDealership(userId: string) {
  const [row] = await db.select().from(dealerships).where(eq(dealerships.ownerId, userId)).limit(1);
  return row ?? null;
}

export async function getDealerStats(dealershipId: string) {
  const [row] = await db
    .select({
      inventory: sql<number>`count(*) filter (where ${vehicles.status} = 'active')::int`,
      views: sql<number>`coalesce((select sum(s.views) from public.vehicle_daily_stats s join public.vehicles v2 on v2.id = s.vehicle_id where v2.dealership_id = ${dealershipId} and s.day > current_date - 30), 0)::int`,
      leads: sql<number>`coalesce((select sum(s.phone_reveals + s.messages) from public.vehicle_daily_stats s join public.vehicles v2 on v2.id = s.vehicle_id where v2.dealership_id = ${dealershipId} and s.day > current_date - 30), 0)::int`,
    })
    .from(vehicles)
    .where(and(eq(vehicles.dealershipId, dealershipId), sql`${vehicles.deletedAt} is null`));
  return row ?? { inventory: 0, views: 0, leads: 0 };
}

export async function getSitemapDealers(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("dealers");
  const rows = await withAnon((tx) =>
    tx
      .select({ slug: dealerships.slug, updatedAt: dealerships.updatedAt })
      .from(dealerships)
      .where(eq(dealerships.status, "verified")),
  );
  return rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() }));
}
