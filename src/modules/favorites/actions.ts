"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { withUser } from "@/db";
import { favorites } from "@/db/schema";
import { createAction } from "@/server/action";

export const toggleFavoriteAction = createAction(
  {
    auth: "user",
    rateLimit: "favorite",
    schema: z.object({ vehicleId: z.string().uuid(), favorite: z.boolean() }),
  },
  async ({ vehicleId, favorite }, { user }) => {
    await withUser(user.id, async (tx) => {
      if (favorite) {
        // RLS only allows favoriting active listings.
        await tx.insert(favorites).values({ userId: user.id, vehicleId }).onConflictDoNothing();
      } else {
        await tx.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.vehicleId, vehicleId)));
      }
    });
    return { favorite };
  },
);
