import "server-only";

import { createHash } from "node:crypto";

import { cacheLife, cacheTag } from "next/cache";

import type { SearchParams } from "@/lib/validation/vehicle";
import { PAGE_SIZE } from "@/lib/vehicle-options";
import { cachedJson } from "@/server/cache";

import { searchWithMeili } from "./meili";
import { searchWithPostgres } from "./postgres";
import type { SearchResult } from "./types";

export type { SearchResult } from "./types";

function cacheKey(params: SearchParams, pageSize: number) {
  const normalized = JSON.stringify(
    Object.entries({ ...params, pageSize })
      .filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0))
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return createHash("sha1").update(normalized).digest("hex");
}

/**
 * Vehicle search: Meilisearch when configured (typo tolerance, fast facets),
 * PostgreSQL full-text search otherwise or on failure. Results are cached in
 * Redis for a short time; every listing mutation bumps the namespace.
 */
export async function searchVehicles(params: SearchParams, pageSize = PAGE_SIZE): Promise<SearchResult> {
  "use cache";
  cacheLife("minutes");
  cacheTag("vehicles", "search");
  return cachedJson("search", cacheKey(params, pageSize), 60, async () => {
    try {
      const meili = await searchWithMeili(params, pageSize);
      if (meili) return meili;
    } catch (error) {
      console.error("[search] meilisearch failed, falling back to postgres", error);
    }
    return searchWithPostgres(params, pageSize);
  });
}
