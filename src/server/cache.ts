import "server-only";

import { getRedis } from "./redis";

/**
 * Shared JSON cache backed by Upstash Redis (no-op when Redis is absent).
 * Namespaces are versioned: bumping a namespace invalidates every key in it
 * without scanning (O(1) invalidation across all serverless instances).
 */
export type CacheNamespace = "vehicles" | "search" | "brands" | "settings" | "dealers" | "stats";

const memoryVersions = new Map<CacheNamespace, number>();

async function namespaceVersion(ns: CacheNamespace): Promise<number> {
  const redis = getRedis();
  if (!redis) return memoryVersions.get(ns) ?? 0;
  try {
    return (await redis.get<number>(`ns:${ns}`)) ?? 0;
  } catch {
    return 0;
  }
}

export async function cachedJson<T>(
  ns: CacheNamespace,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  const redis = getRedis();
  if (!redis) return load();

  const fullKey = `c:${ns}:${await namespaceVersion(ns)}:${key}`;
  try {
    const hit = await redis.get<T>(fullKey);
    if (hit !== null && hit !== undefined) return hit;
  } catch {
    // Redis unavailable → fall through to the database.
  }

  const value = await load();
  try {
    await redis.set(fullKey, value, { ex: ttlSeconds });
  } catch {
    // ignore cache write failures
  }
  return value;
}

export async function invalidateNamespace(...namespaces: CacheNamespace[]): Promise<void> {
  const redis = getRedis();
  for (const ns of namespaces) {
    if (!redis) {
      memoryVersions.set(ns, (memoryVersions.get(ns) ?? 0) + 1);
      continue;
    }
    try {
      await redis.incr(`ns:${ns}`);
    } catch {
      // ignore
    }
  }
}

/**
 * Returns true only the first time `key` is seen within `ttlSeconds`
 * (used to count unique vehicle views per visitor per day).
 */
export async function firstSeen(key: string, ttlSeconds: number): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return memoryFirstSeen(key, ttlSeconds);
  try {
    const res = await redis.set(`seen:${key}`, 1, { nx: true, ex: ttlSeconds });
    return res === "OK";
  } catch {
    return true;
  }
}

const seen = new Map<string, number>();
function memoryFirstSeen(key: string, ttlSeconds: number): boolean {
  const now = Date.now();
  const expires = seen.get(key);
  if (expires && expires > now) return false;
  seen.set(key, now + ttlSeconds * 1000);
  if (seen.size > 50_000) {
    for (const [k, exp] of seen) if (exp <= now) seen.delete(k);
  }
  return true;
}
