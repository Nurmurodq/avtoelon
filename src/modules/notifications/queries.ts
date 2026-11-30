import "server-only";

import { desc, eq } from "drizzle-orm";

import { withUser } from "@/db";
import { notifications } from "@/db/schema";

export async function getNotifications(userId: string, limit = 50) {
  const rows = await withUser(userId, (tx) =>
    tx
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        link: notifications.link,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit),
  );
  return rows.map((r) => ({ ...r, readAt: r.readAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString() }));
}

export type NotificationItem = Awaited<ReturnType<typeof getNotifications>>[number];
