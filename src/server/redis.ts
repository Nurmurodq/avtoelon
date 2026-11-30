import "server-only";

import { Redis } from "@upstash/redis";

import { env, integrations } from "@/env";

let client: Redis | null | undefined;

/** Upstash Redis client, or null when Redis is not configured. */
export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  client = integrations.redis
    ? new Redis({ url: env.UPSTASH_REDIS_REST_URL!, token: env.UPSTASH_REDIS_REST_TOKEN! })
    : null;
  return client;
}
