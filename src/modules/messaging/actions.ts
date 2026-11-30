"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db, withUser } from "@/db";
import { conversations, messages, vehicles } from "@/db/schema";
import { findBannedWords } from "@/modules/vehicles/duplicates";
import { getSettings } from "@/modules/settings/queries";
import { createAction } from "@/server/action";
import { AppError } from "@/server/errors";

import { notifyNewMessage } from "./service";

const body = z.string().trim().min(1, { message: "required" }).max(2000, { message: "too_long" });

async function assertNotSpam(text: string) {
  const settings = await getSettings();
  if (findBannedWords(text, settings.bannedWords).length > 0) throw new AppError("SPAM_DETECTED");
}

/** Buyer starts (or continues) a conversation about a listing. */
export const startConversationAction = createAction(
  {
    auth: "user",
    rateLimit: "conversationStart",
    honeypotField: "website",
    schema: z.object({ vehicleId: z.string().uuid(), body, website: z.string().optional() }),
  },
  async ({ vehicleId, body: text }, { user }) => {
    await assertNotSpam(text);
    const [vehicle] = await db
      .select({ id: vehicles.id, ownerId: vehicles.ownerId, status: vehicles.status })
      .from(vehicles)
      .where(and(eq(vehicles.id, vehicleId), sql`${vehicles.deletedAt} is null`))
      .limit(1);
    if (!vehicle || vehicle.status !== "active") throw new AppError("NOT_FOUND");
    if (vehicle.ownerId === user.id) throw new AppError("INVALID_STATE");

    const { conversationId, isNew } = await withUser(user.id, async (tx) => {
      const inserted = await tx
        .insert(conversations)
        .values({ vehicleId, buyerId: user.id, sellerId: vehicle.ownerId })
        .onConflictDoNothing({ target: [conversations.vehicleId, conversations.buyerId] })
        .returning({ id: conversations.id });
      let id = inserted[0]?.id;
      if (!id) {
        const [existing] = await tx
          .select({ id: conversations.id })
          .from(conversations)
          .where(and(eq(conversations.vehicleId, vehicleId), eq(conversations.buyerId, user.id)))
          .limit(1);
        id = existing?.id;
      }
      if (!id) throw new AppError("INTERNAL");
      await tx.insert(messages).values({ conversationId: id, senderId: user.id, body: text });
      return { conversationId: id, isNew: Boolean(inserted[0]) };
    });

    if (isNew) await db.execute(sql`select public.record_vehicle_event(${vehicleId}::uuid, 'message')`);
    await notifyNewMessage({ recipientId: vehicle.ownerId, senderId: user.id, conversationId, preview: text });
    return { conversationId };
  },
);

export const sendMessageAction = createAction(
  {
    auth: "user",
    rateLimit: "message",
    schema: z.object({ conversationId: z.string().uuid(), body }),
  },
  async ({ conversationId, body: text }, { user }) => {
    await assertNotSpam(text);
    const message = await withUser(user.id, async (tx) => {
      const [conv] = await tx
        .select({ buyerId: conversations.buyerId, sellerId: conversations.sellerId })
        .from(conversations)
        .where(eq(conversations.id, conversationId))
        .limit(1);
      if (!conv) throw new AppError("NOT_FOUND");
      const [row] = await tx.insert(messages).values({ conversationId, senderId: user.id, body: text }).returning({
        id: messages.id,
        createdAt: messages.createdAt,
        body: messages.body,
        senderId: messages.senderId,
      });
      return { ...row!, recipientId: conv.buyerId === user.id ? conv.sellerId : conv.buyerId };
    });
    await notifyNewMessage({ recipientId: message.recipientId, senderId: user.id, conversationId, preview: text });
    return {
      id: message.id,
      body: message.body,
      senderId: message.senderId,
      createdAt: message.createdAt.toISOString(),
    };
  },
);

export const markConversationReadAction = createAction(
  { auth: "user", schema: z.object({ conversationId: z.string().uuid() }) },
  async ({ conversationId }, { user }) => {
    await withUser(user.id, (tx) => tx.execute(sql`select public.mark_conversation_read(${conversationId}::uuid)`));
    return { ok: true };
  },
);

/** Messages newer than `after` (gap backfill when a Realtime channel (re)subscribes). */
export const fetchNewMessagesAction = createAction(
  { auth: "user", schema: z.object({ conversationId: z.string().uuid(), after: z.string().datetime().nullable() }) },
  async ({ conversationId, after }, { user }) => {
    const { getMessages } = await import("./queries");
    const list = await getMessages(user.id, conversationId);
    return after ? list.filter((m) => m.createdAt > after) : list;
  },
);
