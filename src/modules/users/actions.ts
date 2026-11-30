"use server";

import { eq } from "drizzle-orm";

import { withUser } from "@/db";
import { profiles } from "@/db/schema";
import { profileSchema } from "@/lib/validation/profile";
import { createAction } from "@/server/action";

export const updateProfileAction = createAction(
  { auth: "user", rateLimit: "profile", schema: profileSchema },
  async (input, { user }) => {
    await withUser(user.id, (tx) =>
      tx
        .update(profiles)
        .set({
          fullName: input.fullName,
          bio: input.bio,
          telegram: input.telegram,
          regionCode: input.regionCode,
          city: input.city,
          locale: input.locale,
          emailNotifications: input.emailNotifications,
        })
        .where(eq(profiles.id, user.id)),
    );
    return { ok: true };
  },
);
