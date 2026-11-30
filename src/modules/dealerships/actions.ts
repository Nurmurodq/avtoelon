"use server";

import { eq } from "drizzle-orm";

import { db, withUser } from "@/db";
import { dealerships } from "@/db/schema";
import { slugify } from "@/lib/slug";
import { dealershipSchema } from "@/lib/validation/profile";
import { invalidateTag } from "@/modules/vehicles/cache";
import { createAction } from "@/server/action";
import { AppError } from "@/server/errors";

async function uniqueSlug(name: string, excludeId?: string) {
  const base = slugify(name) || "avtosalon";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    const [row] = await db
      .select({ id: dealerships.id })
      .from(dealerships)
      .where(eq(dealerships.slug, candidate))
      .limit(1);
    if (!row || row.id === excludeId) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Creates the dealership application (pending verification) or updates the existing profile. */
export const saveDealershipAction = createAction(
  { auth: "user", rateLimit: "dealership", honeypotField: "website_hp", schema: dealershipSchema },
  async (input, { user }) => {
    const [existing] = await db.select().from(dealerships).where(eq(dealerships.ownerId, user.id)).limit(1);
    const values = {
      name: input.name,
      legalName: input.legalName,
      tin: input.tin,
      description: input.description,
      phone: input.phone,
      email: input.email,
      website: input.website,
      telegram: input.telegram,
      regionCode: input.regionCode,
      city: input.city,
      address: input.address,
      workingHours: input.workingHours,
    };

    if (!existing) {
      const slug = await uniqueSlug(input.name);
      await withUser(user.id, (tx) => tx.insert(dealerships).values({ ...values, ownerId: user.id, slug }));
      return { created: true };
    }

    if (existing.status === "suspended") throw new AppError("FORBIDDEN");
    // Guard trigger resets verification when name / legal name / TIN change.
    await withUser(user.id, (tx) => tx.update(dealerships).set(values).where(eq(dealerships.id, existing.id)));
    await invalidateTag("dealers");
    await invalidateTag(`dealer:${existing.slug}`);
    return { created: false };
  },
);
