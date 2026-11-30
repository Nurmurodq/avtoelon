import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { env } from "@/env";

/** Best-effort client IP (Cloudflare → Vercel → generic proxies). */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "0.0.0.0"
  );
}

export async function getUserAgent(): Promise<string | null> {
  return (await headers()).get("user-agent");
}

/** One-way hash so raw IPs are never stored or used as cache keys. */
export function hashIdentifier(value: string): string {
  return createHash("sha256").update(`${env.IP_HASH_SALT}:${value}`).digest("hex").slice(0, 32);
}
