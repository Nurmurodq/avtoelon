import "server-only";

import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

import { db, withUser } from "@/db";
import { conversations, vehicleDailyStats, vehicles } from "@/db/schema";

import { selectCards, toCard, type VehicleCard } from "./read-model";

export type OwnerVehicle = VehicleCard & {
  rejectionReason: string | null;
  expiresAt: string | null;
  submittedAt: string | null;
  updatedAt: string;
  viewsCount: number;
  favoritesCount: number;
  phoneRevealsCount: number;
  featuredUntil: string | null;
  topUntil: string | null;
  urgentUntil: string | null;
};

/** All of the user's listings (RLS: owners see every status of their own rows). */
export async function getMyVehicles(userId: string): Promise<OwnerVehicle[]> {
  return withUser(userId, async (tx) => {
    const rows = await selectCards(tx)
      .where(and(eq(vehicles.ownerId, userId), sql`${vehicles.deletedAt} is null`))
      .orderBy(desc(vehicles.updatedAt));
    if (rows.length === 0) return [];
    const extra = await tx
      .select({
        id: vehicles.id,
        rejectionReason: vehicles.rejectionReason,
        expiresAt: vehicles.expiresAt,
        submittedAt: vehicles.submittedAt,
        updatedAt: vehicles.updatedAt,
        viewsCount: vehicles.viewsCount,
        favoritesCount: vehicles.favoritesCount,
        phoneRevealsCount: vehicles.phoneRevealsCount,
      })
      .from(vehicles)
      .where(
        inArray(
          vehicles.id,
          rows.map((r) => r.id),
        ),
      );
    const byId = new Map(extra.map((e) => [e.id, e]));
    return rows.map((r) => {
      const e = byId.get(r.id)!;
      return {
        ...toCard(r),
        rejectionReason: e.rejectionReason,
        expiresAt: e.expiresAt?.toISOString() ?? null,
        submittedAt: e.submittedAt?.toISOString() ?? null,
        updatedAt: e.updatedAt.toISOString(),
        viewsCount: e.viewsCount,
        favoritesCount: e.favoritesCount,
        phoneRevealsCount: e.phoneRevealsCount,
        featuredUntil: r.featuredUntil?.toISOString() ?? null,
        topUntil: r.topUntil?.toISOString() ?? null,
        urgentUntil: r.urgentUntil?.toISOString() ?? null,
      };
    });
  });
}

export type DailyPoint = { day: string; views: number; phoneReveals: number; favorites: number; messages: number };

function fillSeries(rows: DailyPoint[], days: number): DailyPoint[] {
  const map = new Map(rows.map((r) => [r.day, r]));
  const out: DailyPoint[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    out.push(map.get(key) ?? { day: key, views: 0, phoneReveals: 0, favorites: 0, messages: 0 });
  }
  return out;
}

/** Aggregated statistics for the dashboard overview (RLS: owner's vehicles only). */
export async function getOwnerOverview(userId: string) {
  return withUser(userId, async (tx) => {
    const since30 = sql`current_date - 29`;
    const series = await tx
      .select({
        day: sql<string>`to_char(${vehicleDailyStats.day}, 'YYYY-MM-DD')`,
        views: sql<number>`sum(${vehicleDailyStats.views})::int`,
        phoneReveals: sql<number>`sum(${vehicleDailyStats.phoneReveals})::int`,
        favorites: sql<number>`sum(${vehicleDailyStats.favorites})::int`,
        messages: sql<number>`sum(${vehicleDailyStats.messages})::int`,
      })
      .from(vehicleDailyStats)
      .innerJoin(vehicles, eq(vehicles.id, vehicleDailyStats.vehicleId))
      .where(and(eq(vehicles.ownerId, userId), gte(vehicleDailyStats.day, since30)))
      .groupBy(vehicleDailyStats.day);

    const [counts] = await tx
      .select({
        active: sql<number>`count(*) filter (where ${vehicles.status} = 'active')::int`,
        pending: sql<number>`count(*) filter (where ${vehicles.status} = 'pending')::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(vehicles)
      .where(and(eq(vehicles.ownerId, userId), sql`${vehicles.deletedAt} is null`));

    const [conv] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(conversations)
      .where(and(eq(conversations.sellerId, userId), gte(conversations.createdAt, sql`now() - interval '30 days'`)));

    const full = fillSeries(series, 30);
    const sum = (k: keyof Omit<DailyPoint, "day">) => full.reduce((acc, p) => acc + p[k], 0);
    return {
      series: full.slice(-14),
      totals: {
        views: sum("views"),
        phoneReveals: sum("phoneReveals"),
        favorites: sum("favorites"),
        conversations: conv?.count ?? 0,
      },
      counts: counts ?? { active: 0, pending: 0, total: 0 },
    };
  });
}

export async function getVehicleSeries(userId: string, vehicleId: string, days = 30): Promise<DailyPoint[]> {
  const rows = await withUser(userId, (tx) =>
    tx
      .select({
        day: sql<string>`to_char(${vehicleDailyStats.day}, 'YYYY-MM-DD')`,
        views: vehicleDailyStats.views,
        phoneReveals: vehicleDailyStats.phoneReveals,
        favorites: vehicleDailyStats.favorites,
        messages: vehicleDailyStats.messages,
      })
      .from(vehicleDailyStats)
      .where(
        and(eq(vehicleDailyStats.vehicleId, vehicleId), gte(vehicleDailyStats.day, sql`current_date - ${days - 1}`)),
      ),
  );
  return fillSeries(rows, days);
}

/** Privileged existence check used by owner pages (explicit owner filter). */
export async function ownsVehicle(userId: string, vehicleId: string) {
  const [row] = await db
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.ownerId, userId)))
    .limit(1);
  return Boolean(row);
}
