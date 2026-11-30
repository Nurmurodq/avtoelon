import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { env } from "@/env";

/**
 * Picks the client IP from the header set by the edge in front of the app.
 * Only that header is trusted — anything else could be supplied by the client
 * to dodge IP-based rate limits.
 *   - Vercel: `x-real-ip` (overwritten by the platform)
 *   - Netlify: `x-nf-client-connection-ip` (set by the platform)
 *   - Cloudflare: `cf-connecting-ip` (set CLIENT_IP_HEADER; lock the origin to Cloudflare)
 *   - Generic reverse proxy: right-most `x-forwarded-for` hop (appended by the nearest proxy)
 */
export function pickClientIp(h: Pick<Headers, "get">, header: string): string {
  const value = h.get(header);
  if (!value) return "0.0.0.0";
  if (header === "x-forwarded-for") {
    const hops = value
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    return hops.at(-1) ?? "0.0.0.0";
  }
  return value.trim();
}

export function clientIpHeader(): string {
  if (env.CLIENT_IP_HEADER) return env.CLIENT_IP_HEADER;
  if (process.env.VERCEL) return "x-real-ip";
  if (process.env.NETLIFY || process.env.NETLIFY_DEV) return "x-nf-client-connection-ip";
  return "x-forwarded-for";
}

export async function getClientIp(): Promise<string> {
  return pickClientIp(await headers(), clientIpHeader());
}

export async function getUserAgent(): Promise<string | null> {
  return (await headers()).get("user-agent");
}

/** One-way hash so raw IPs are never stored or used as cache keys. */
export function hashIdentifier(value: string): string {
  return createHash("sha256").update(`${env.IP_HASH_SALT}:${value}`).digest("hex").slice(0, 32);
}
