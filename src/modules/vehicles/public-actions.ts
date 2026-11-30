"use server";

import { and, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";

import { db } from "@/db";
import { vehicles } from "@/db/schema";
import { createAction } from "@/server/action";
import { firstSeen } from "@/server/cache";
import { AppError } from "@/server/errors";
import { hashIdentifier } from "@/server/request";

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless/i;

/**
 * Reveals the seller's phone number. Rate-limited per visitor and only for
 * active listings whose owner chose to show the phone. Counted in statistics.
 */
export const revealPhoneAction = createAction(
  { auth: "public", rateLimit: "phoneReveal", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user, ip }) => {
    const [row] = await db
      .select({ phone: vehicles.contactPhone, showPhone: vehicles.showPhone, ownerId: vehicles.ownerId })
      .from(vehicles)
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.status, "active"), sql`${vehicles.deletedAt} is null`))
      .limit(1);
    if (!row || !row.showPhone || !row.phone) throw new AppError("NOT_FOUND");

    const viewer = user?.id ?? hashIdentifier(ip);
    if (row.ownerId !== user?.id && (await firstSeen(`phone:${vehicleId}:${viewer}`, 86_400))) {
      await db.execute(sql`select public.record_vehicle_event(${vehicleId}::uuid, 'phone_reveal')`);
    }
    return { phone: row.phone };
  },
);

/** Counts a unique (per visitor per day) listing view; ignores bots and owners. */
export const recordViewAction = createAction(
  { auth: "public", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user, ip }) => {
    const ua = (await headers()).get("user-agent") ?? "";
    if (BOT_UA.test(ua)) return { counted: false };
    const viewer = user?.id ?? hashIdentifier(`${ip}:${ua}`);
    if (!(await firstSeen(`view:${vehicleId}:${viewer}`, 86_400))) return { counted: false };

    const [row] = await db
      .select({ ownerId: vehicles.ownerId, status: vehicles.status })
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .limit(1);
    if (!row || row.status !== "active" || row.ownerId === user?.id) return { counted: false };
    await db.execute(sql`select public.record_vehicle_event(${vehicleId}::uuid, 'view')`);
    return { counted: true };
  },
);
