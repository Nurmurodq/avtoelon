import { and, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { favorites, notifications } from "@/db/schema";
import { getSessionUser, isStaff } from "@/server/auth";

export type MeResponse = {
  user: {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    phone: string | null;
    role: string;
    status: string;
    isStaff: boolean;
    dealership: { slug: string; name: string; status: string } | null;
  } | null;
  favoriteIds: string[];
  unreadNotifications: number;
  unreadMessages: number;
};

/** Per-user state for client components (keeps public pages fully cacheable). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json<MeResponse>(
      { user: null, favoriteIds: [], unreadNotifications: 0, unreadMessages: 0 },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const [favRows, [notif], [msgs]] = await Promise.all([
    db.select({ id: favorites.vehicleId }).from(favorites).where(eq(favorites.userId, user.id)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    db.execute<{ count: number }>(sql`
      select count(*)::int as count
        from public.messages m
        join public.conversations c on c.id = m.conversation_id
       where ${user.id}::uuid in (c.buyer_id, c.seller_id)
         and m.sender_id <> ${user.id}::uuid
         and m.created_at > coalesce(
           case when c.buyer_id = ${user.id}::uuid then c.buyer_last_read_at else c.seller_last_read_at end,
           '-infinity'::timestamptz)`),
  ]);

  return NextResponse.json<MeResponse>(
    {
      user: {
        id: user.id,
        name: user.fullName,
        avatarUrl: user.avatarUrl,
        phone: user.phone,
        role: user.role,
        status: user.status,
        isStaff: isStaff(user),
        dealership: user.dealership
          ? { slug: user.dealership.slug, name: user.dealership.name, status: user.dealership.status }
          : null,
      },
      favoriteIds: favRows.map((f) => f.id),
      unreadNotifications: notif?.count ?? 0,
      unreadMessages: msgs?.count ?? 0,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
