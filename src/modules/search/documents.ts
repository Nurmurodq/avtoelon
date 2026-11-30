import "server-only";

import { eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { brands, dealerships, models, vehicles } from "@/db/schema";
import { cardColumns, toCard } from "@/modules/vehicles/read-model";

import { ensureIndexSettings, vehiclesIndex, type VehicleDocument } from "./meili";

const TOP_BOOST_MS = 10 * 365 * 24 * 3600 * 1000;

async function loadDocuments(ids?: string[]): Promise<VehicleDocument[]> {
  const rows = await db
    .select({
      ...cardColumns,
      driveType: vehicles.driveType,
      color: vehicles.color,
      customsCleared: vehicles.customsCleared,
      dealershipId: vehicles.dealershipId,
      bumpedAt: vehicles.bumpedAt,
      viewsCount: vehicles.viewsCount,
      description: vehicles.description,
    })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .leftJoin(dealerships, eq(dealerships.id, vehicles.dealershipId))
    .where(
      ids
        ? inArray(vehicles.id, ids)
        : sql`${vehicles.status} = 'active' and ${vehicles.deletedAt} is null`,
    );

  const now = Date.now();
  return rows
    .filter((r) => r.status === "active")
    .map((r) => {
      const card = toCard(r, now);
      const published = (r.bumpedAt ?? r.publishedAt ?? new Date()).getTime();
      const topUntilTs = r.topUntil?.getTime() ?? 0;
      return {
        ...card,
        modelSlugFull: `${card.brandSlug}/${card.modelSlug}`,
        driveType: r.driveType,
        color: r.color,
        customsCleared: r.customsCleared,
        sellerType: card.dealer ? "dealer" : "private",
        dealerSlug: card.dealer?.slug ?? null,
        publishedAtTs: r.publishedAt?.getTime() ?? 0,
        rankTs: published + (topUntilTs > now ? TOP_BOOST_MS : 0),
        topUntilTs,
        featuredUntilTs: r.featuredUntil?.getTime() ?? 0,
        urgentUntilTs: r.urgentUntil?.getTime() ?? 0,
        viewsCount: r.viewsCount,
        description: (r.description ?? "").slice(0, 1000),
      } satisfies VehicleDocument;
    });
}

/** Upserts active listings and removes everything else from the search index. */
export async function syncVehiclesToSearch(ids: string[]): Promise<void> {
  const index = vehiclesIndex();
  if (!index || ids.length === 0) return;
  try {
    const docs = await loadDocuments(ids);
    const activeIds = new Set(docs.map((d) => d.id));
    const removed = ids.filter((id) => !activeIds.has(id));
    if (docs.length) await index.addDocuments(docs, { primaryKey: "id" });
    if (removed.length) await index.deleteDocuments(removed);
  } catch (error) {
    // Search sync must never break the main flow; the nightly reindex heals drift.
    console.error("[search] sync failed", error);
  }
}

/** Full rebuild of the index (admin action + cron). */
export async function reindexAllVehicles(): Promise<{ indexed: number }> {
  const index = vehiclesIndex();
  if (!index) return { indexed: 0 };
  await ensureIndexSettings();
  const docs = await loadDocuments();
  await index.deleteAllDocuments().waitTask();
  for (let i = 0; i < docs.length; i += 1000) {
    await index.addDocuments(docs.slice(i, i + 1000), { primaryKey: "id" }).waitTask();
  }
  return { indexed: docs.length };
}
