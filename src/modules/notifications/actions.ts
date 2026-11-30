"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { withUser } from "@/db";
import { notifications } from "@/db/schema";
import { createAction } from "@/server/action";

export const markNotificationsReadAction = createAction(
  { auth: "user", schema: z.object({ ids: z.array(z.string().uuid()).max(200).optional() }) },
  async ({ ids }, { user }) => {
    await withUser(user.id, (tx) =>
      tx
        .update(notifications)
        .set({ readAt: sql`now()` })
        .where(
          and(
            eq(notifications.userId, user.id),
            isNull(notifications.readAt),
            ids?.length ? inArray(notifications.id, ids) : undefined,
          ),
        ),
    );
    return { ok: true };
  },
);

export const deleteNotificationAction = createAction(
  { auth: "user", schema: z.object({ id: z.string().uuid() }) },
  async ({ id }, { user }) => {
    await withUser(user.id, (tx) =>
      tx.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, user.id))),
    );
    return { ok: true };
  },
);
