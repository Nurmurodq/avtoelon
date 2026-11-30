import "server-only";

import { and, eq, gt, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { notifications, profiles } from "@/db/schema";
import { notify } from "@/modules/notifications/service";

/**
 * In-app "new message" notification, throttled so an active chat does not
 * flood the recipient: at most one unread notification per conversation per 10 minutes.
 */
export async function notifyNewMessage(opts: {
  recipientId: string;
  senderId: string;
  conversationId: string;
  preview: string;
}) {
  const [existing] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, opts.recipientId),
        eq(notifications.type, "new_message"),
        isNull(notifications.readAt),
        gt(notifications.createdAt, sql`now() - interval '10 minutes'`),
        sql`${notifications.data} ->> 'conversationId' = ${opts.conversationId}`,
      ),
    )
    .limit(1);
  if (existing) return;

  const [sender] = await db
    .select({ name: profiles.fullName })
    .from(profiles)
    .where(eq(profiles.id, opts.senderId))
    .limit(1);
  await notify({
    userId: opts.recipientId,
    type: "new_message",
    params: { name: sender?.name ?? "AutoSavdo", preview: opts.preview.slice(0, 80) },
    link: `/kabinet/xabarlar/${opts.conversationId}`,
    data: { conversationId: opts.conversationId },
  });
}
