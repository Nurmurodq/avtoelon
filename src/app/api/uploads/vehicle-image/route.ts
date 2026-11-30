import { randomUUID } from "node:crypto";

import { count, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db, withUser } from "@/db";
import { vehicleImages } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_UPLOAD_BYTES, processVehicleImage } from "@/modules/vehicles/images";
import { getOwnedVehicle, refreshImageSummary, requireRemoderation } from "@/modules/vehicles/service";
import { getSettings } from "@/modules/settings/queries";
import { toActionError } from "@/server/action";
import { getSessionUser } from "@/server/auth";
import { AppError } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";

export const maxDuration = 30;

function errorResponse(error: unknown) {
  const actionError = toActionError(error);
  const status = error instanceof AppError ? error.status : actionError.code === "INTERNAL" ? 500 : 400;
  if (actionError.code === "INTERNAL") console.error("[upload] failed", error);
  return NextResponse.json({ ok: false, error: actionError }, { status });
}

/**
 * Secure vehicle photo upload:
 * auth → rate limit → ownership → count limit → content sniffing + re-encode
 * (Sharp strips EXIF/GPS) → upload into the user's own storage folder (storage
 * RLS) → DB row inserted under RLS.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) throw new AppError("UNAUTHORIZED");
    if (user.status !== "active") throw new AppError("ACCOUNT_SUSPENDED");
    await enforceRateLimit("imageUpload", user.id);

    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError("UPLOAD_FAILED", "Too large");

    const form = await request.formData();
    const file = form.get("file");
    const vehicleId = String(form.get("vehicleId") ?? "");
    if (!(file instanceof File) || !/^[0-9a-f-]{36}$/.test(vehicleId)) throw new AppError("VALIDATION");

    const vehicle = await getOwnedVehicle(user.id, vehicleId);
    const settings = await getSettings();
    const [existing] = await db
      .select({ value: count() })
      .from(vehicleImages)
      .where(eq(vehicleImages.vehicleId, vehicle.id));
    if ((existing?.value ?? 0) >= settings.maxImagesPerListing) throw new AppError("LIMIT_REACHED");

    const processed = await processVehicleImage(Buffer.from(await file.arrayBuffer()));

    const supabase = await createSupabaseServerClient();
    const base = `${user.id}/${vehicle.id}/${randomUUID()}`;
    for (const [suffix, buf] of [
      ["lg", processed.large],
      ["sm", processed.small],
    ] as const) {
      const { error } = await supabase.storage
        .from("vehicle-images")
        .upload(`${base}-${suffix}.webp`, buf, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
      if (error) throw new AppError("UPLOAD_FAILED", error.message);
    }
    const urlLg = supabase.storage.from("vehicle-images").getPublicUrl(`${base}-lg.webp`).data.publicUrl;
    const urlSm = supabase.storage.from("vehicle-images").getPublicUrl(`${base}-sm.webp`).data.publicUrl;

    const [image] = await withUser(user.id, (tx) =>
      tx
        .insert(vehicleImages)
        .values({
          vehicleId: vehicle.id,
          ownerId: user.id,
          storagePath: base,
          urlLg,
          urlSm,
          width: processed.width,
          height: processed.height,
          position: existing?.value ?? 0,
          dhash: processed.dhash,
          blurDataUrl: processed.blurDataUrl,
        })
        .returning({ id: vehicleImages.id }),
    );

    await refreshImageSummary(vehicle.id);
    await requireRemoderation(user, vehicle);

    return NextResponse.json({
      ok: true,
      data: { id: image!.id, urlSm, urlLg, width: processed.width, height: processed.height },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
