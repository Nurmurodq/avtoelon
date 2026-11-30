import "server-only";

import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { withUser } from "@/db";
import { brands, conversations, messages, models, publicProfiles, vehicles } from "@/db/schema";
import { vehicleSlug } from "@/lib/slug";

export type ConversationSummary = {
  id: string;
  role: "buyer" | "seller";
  other: { id: string; name: string | null; avatarUrl: string | null; lastSeenAt: string | null };
  vehicle: {
    id: string;
    title: string;
    slug: string;
    cover: string | null;
    price: number | null;
    currency: string;
  } | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastSenderId: string | null;
  unread: number;
};

const otherProfile = alias(publicProfiles, "other_profile");

export async function getConversations(userId: string): Promise<ConversationSummary[]> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select({
        id: conversations.id,
        buyerId: conversations.buyerId,
        sellerId: conversations.sellerId,
        lastMessageAt: conversations.lastMessageAt,
        lastMessagePreview: conversations.lastMessagePreview,
        lastSenderId: conversations.lastSenderId,
        otherId: otherProfile.id,
        otherName: otherProfile.fullName,
        otherAvatar: otherProfile.avatarUrl,
        otherLastSeen: otherProfile.lastSeenAt,
        vehicleId: vehicles.id,
        vehicleNumber: vehicles.number,
        vehicleYear: vehicles.year,
        vehicleCover: vehicles.coverImageUrl,
        vehiclePrice: vehicles.price,
        vehicleCurrency: vehicles.currency,
        brandName: brands.name,
        modelName: models.name,
        unread: sql<number>`(
          select count(*)::int from public.messages m
           where m.conversation_id = ${conversations.id}
             and m.sender_id <> ${userId}::uuid
             and m.created_at > coalesce(
               case when ${conversations.buyerId} = ${userId}::uuid then ${conversations.buyerLastReadAt} else ${conversations.sellerLastReadAt} end,
               '-infinity'::timestamptz))`,
      })
      .from(conversations)
      .leftJoin(
        otherProfile,
        sql`${otherProfile.id} = case when ${conversations.buyerId} = ${userId}::uuid then ${conversations.sellerId} else ${conversations.buyerId} end`,
      )
      .leftJoin(vehicles, eq(vehicles.id, conversations.vehicleId))
      .leftJoin(brands, eq(brands.id, vehicles.brandId))
      .leftJoin(models, eq(models.id, vehicles.modelId))
      .where(or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId)))
      .orderBy(desc(sql`coalesce(${conversations.lastMessageAt}, ${conversations.createdAt})`))
      .limit(100);

    return rows.map((r) => ({
      id: r.id,
      role: r.buyerId === userId ? "buyer" : "seller",
      other: {
        id: r.otherId ?? (r.buyerId === userId ? r.sellerId : r.buyerId),
        name: r.otherName ?? null,
        avatarUrl: r.otherAvatar ?? null,
        lastSeenAt: r.otherLastSeen?.toISOString() ?? null,
      },
      vehicle:
        r.vehicleId && r.brandName && r.modelName && r.vehicleYear && r.vehicleNumber
          ? {
              id: r.vehicleId,
              title: `${r.brandName} ${r.modelName} ${r.vehicleYear}`,
              slug: vehicleSlug({
                brandName: r.brandName,
                modelName: r.modelName,
                year: r.vehicleYear,
                number: r.vehicleNumber,
              }),
              cover: r.vehicleCover,
              price: r.vehiclePrice,
              currency: r.vehicleCurrency ?? "USD",
            }
          : null,
      lastMessageAt: r.lastMessageAt?.toISOString() ?? null,
      lastMessagePreview: r.lastMessagePreview,
      lastSenderId: r.lastSenderId,
      unread: r.unread,
    }));
  });
}

export type ChatMessage = { id: string; senderId: string; body: string; createdAt: string };

export async function getMessages(userId: string, conversationId: string, before?: string): Promise<ChatMessage[]> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select({ id: messages.id, senderId: messages.senderId, body: messages.body, createdAt: messages.createdAt })
      .from(messages)
      .where(
        and(eq(messages.conversationId, conversationId), before ? lt(messages.createdAt, new Date(before)) : undefined),
      )
      .orderBy(desc(messages.createdAt))
      .limit(60);
    return rows.reverse().map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }));
  });
}
