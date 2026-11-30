import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/env";
import { runMaintenance } from "@/modules/maintenance/run";

export const maxDuration = 300;

function authorized(request: NextRequest) {
  const secret = env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Invoked by Vercel Cron (see vercel.json) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const reindex = request.nextUrl.searchParams.get("reindex") === "1";
  const result = await runMaintenance({ reindex });
  return NextResponse.json({ ok: true, ...result });
}
