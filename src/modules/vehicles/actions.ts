"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db, withUser } from "@/db";
import { vehicleImages, vehicles } from "@/db/schema";
import { saveDraftSchema } from "@/lib/validation/vehicle";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createAction } from "@/server/action";
import { AppError } from "@/server/errors";

import {
  changeListingStatus,
  getOwnedVehicle,
  refreshImageSummary,
  reorderImages,
  requireRemoderation,
  saveBasics,
  savePricing,
  saveSpecs,
  submitVehicle,
} from "./service";

export const saveDraftAction = createAction(
  { auth: "user", rateLimit: "listingUpdate", schema: saveDraftSchema },
  async (input, { user }) => {
    switch (input.step) {
      case "basics":
        return saveBasics(user, input.vehicleId, input.data);
      case "specs":
        return saveSpecs(user, input.vehicleId, input.data);
      case "pricing":
        return savePricing(user, input.vehicleId, input.data);
    }
  },
);

export const submitVehicleAction = createAction(
  { auth: "user", rateLimit: "listingCreate", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user }) => submitVehicle(user, vehicleId),
);

export const changeListingStatusAction = createAction(
  {
    auth: "user",
    rateLimit: "listingUpdate",
    schema: z.object({ vehicleId: z.string().uuid(), command: z.enum(["pause", "resume", "sold", "delete"]) }),
  },
  async ({ vehicleId, command }, { user }) => changeListingStatus(user, vehicleId, command),
);

export const reorderImagesAction = createAction(
  {
    auth: "user",
    rateLimit: "listingUpdate",
    schema: z.object({ vehicleId: z.string().uuid(), orderedIds: z.array(z.string().uuid()).min(1).max(40) }),
  },
  async ({ vehicleId, orderedIds }, { user }) => {
    await reorderImages(user, vehicleId, orderedIds);
    return { ok: true };
  },
);

export const deleteImageAction = createAction(
  { auth: "user", rateLimit: "imageUpload", schema: z.object({ imageId: z.string().uuid() }) },
  async ({ imageId }, { user }) => {
    const deleted = await withUser(user.id, (tx) =>
      tx
        .delete(vehicleImages)
        .where(and(eq(vehicleImages.id, imageId), eq(vehicleImages.ownerId, user.id)))
        .returning({ storagePath: vehicleImages.storagePath, vehicleId: vehicleImages.vehicleId }),
    );
    const row = deleted[0];
    if (!row) throw new AppError("NOT_FOUND");
    // Storage path is always inside the owner's folder (enforced at upload); storage policies
    // let owners delete their own objects, so the user's own session is enough.
    const supabase = await createSupabaseServerClient();
    const { error: storageError } = await supabase.storage
      .from("vehicle-images")
      .remove([`${row.storagePath}-lg.webp`, `${row.storagePath}-sm.webp`]);
    if (storageError) console.warn("[images] storage cleanup failed", storageError.message);
    await refreshImageSummary(row.vehicleId);
    const vehicle = await getOwnedVehicle(user.id, row.vehicleId);
    await requireRemoderation(user, vehicle);
    return { ok: true };
  },
);

/** Images of an owned listing in display order (used by the wizard after reloads). */
export const listImagesAction = createAction(
  { auth: "user", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user }) => {
    await getOwnedVehicle(user.id, vehicleId);
    return db
      .select({
        id: vehicleImages.id,
        urlSm: vehicleImages.urlSm,
        urlLg: vehicleImages.urlLg,
        width: vehicleImages.width,
        height: vehicleImages.height,
      })
      .from(vehicleImages)
      .where(eq(vehicleImages.vehicleId, vehicleId))
      .orderBy(asc(vehicleImages.position), asc(vehicleImages.createdAt));
  },
);

export const deleteDraftAction = createAction(
  { auth: "user", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user }) => {
    const vehicle = await getOwnedVehicle(user.id, vehicleId);
    if (vehicle.status !== "draft") throw new AppError("INVALID_STATE");
    await withUser(user.id, (tx) =>
      tx
        .update(vehicles)
        .set({ status: "archived", deletedAt: sql`now()` })
        .where(eq(vehicles.id, vehicleId)),
    );
    return { ok: true };
  },
);
