import "server-only";

import { Ratelimit } from "@upstash/ratelimit";

import { AppError } from "./errors";
import { getRedis } from "./redis";

type Window = `${number} ${"s" | "m" | "h" | "d"}`;

/** Central catalogue of rate limits (requests per window, per identifier). */
export const RATE_LIMITS = {
  // Per phone number / account (stops SMS pumping and credential stuffing per victim)…
  otpRequest: { limit: 5, window: "15 m" },
  login: { limit: 10, window: "15 m" },
  // …plus a looser per-IP ceiling: many Uzbek mobile users share carrier-grade NAT addresses.
  otpRequestIp: { limit: 40, window: "15 m" },
  loginIp: { limit: 150, window: "15 m" },
  listingCreate: { limit: 15, window: "1 d" },
  listingUpdate: { limit: 120, window: "1 h" },
  imageUpload: { limit: 80, window: "10 m" },
  message: { limit: 30, window: "1 m" },
  conversationStart: { limit: 20, window: "1 h" },
  report: { limit: 10, window: "1 h" },
  phoneReveal: { limit: 40, window: "1 h" },
  favorite: { limit: 120, window: "1 m" },
  payment: { limit: 10, window: "10 m" },
  dealership: { limit: 5, window: "1 d" },
  profile: { limit: 30, window: "10 m" },
  admin: { limit: 300, window: "1 m" },
  search: { limit: 120, window: "1 m" },
} as const satisfies Record<string, { limit: number; window: Window }>;

export type RateLimitName = keyof typeof RATE_LIMITS;

const limiters = new Map<RateLimitName, Ratelimit>();

function windowMs(window: Window): number {
  const [n, unit] = window.split(" ") as [string, "s" | "m" | "h" | "d"];
  const mult = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit];
  return Number(n) * mult;
}

// In-memory sliding window fallback (single instance) for local development.
const memory = new Map<string, number[]>();

function memoryLimit(name: RateLimitName, id: string) {
  const { limit, window } = RATE_LIMITS[name];
  const now = Date.now();
  const key = `${name}:${id}`;
  const hits = (memory.get(key) ?? []).filter((t) => t > now - windowMs(window));
  const success = hits.length < limit;
  if (success) hits.push(now);
  memory.set(key, hits);
  return { success, remaining: Math.max(0, limit - hits.length), reset: now + windowMs(window) };
}

export async function checkRateLimit(name: RateLimitName, identifier: string) {
  if (process.env.DISABLE_RATE_LIMIT === "1" && process.env.NODE_ENV !== "production") {
    return { success: true, remaining: Infinity, reset: 0 };
  }
  const redis = getRedis();
  if (!redis) return memoryLimit(name, identifier);

  let limiter = limiters.get(name);
  if (!limiter) {
    const { limit, window } = RATE_LIMITS[name];
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, window),
      prefix: `rl:${name}`,
      analytics: false,
    });
    limiters.set(name, limiter);
  }
  try {
    const res = await limiter.limit(identifier);
    return { success: res.success, remaining: res.remaining, reset: res.reset };
  } catch {
    // Fail open on Redis outages but keep a per-instance guard.
    return memoryLimit(name, identifier);
  }
}

/** Throws RATE_LIMITED when the identifier exceeded the limit. */
export async function enforceRateLimit(name: RateLimitName, identifier: string) {
  const res = await checkRateLimit(name, identifier);
  if (!res.success) throw new AppError("RATE_LIMITED");
  return res;
}
