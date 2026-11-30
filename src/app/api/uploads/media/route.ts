import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

import { withUser } from "@/db";
import { dealerships, profiles } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_UPLOAD_BYTES, processCoverImage, processSquareImage } from "@/modules/vehicles/images";
import { getOwnDealership } from "@/modules/dealerships/queries";
import { toActionError } from "@/server/action";
import { getSessionUser } from "@/server/auth";
import { AppError } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";

const KINDS = ["avatar", "dealer-logo", "dealer-cover"] as const;
type Kind = (typeof KINDS)[number];

/** Avatar / dealership logo & cover upload (re-encoded, metadata stripped, stored in the user's folder). */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) throw new AppError("UNAUTHORIZED");
    if (user.status !== "active") throw new AppError("ACCOUNT_SUSPENDED");
    await enforceRateLimit("imageUpload", user.id);

    const form = await request.formData();
    const kind = String(form.get("kind")) as Kind;
    const file = form.get("file");
    if (!KINDS.includes(kind) || !(file instanceof File) || file.size > MAX_UPLOAD_BYTES)
      throw new AppError("VALIDATION");

    const buffer = Buffer.from(await file.arrayBuffer());
    const processed = kind === "dealer-cover" ? await processCoverImage(buffer) : await processSquareImage(buffer);
    const bucket = kind === "avatar" ? "avatars" : "dealership-media";
    const path = `${user.id}/${kind}-${randomUUID()}.webp`;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, processed, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) throw new AppError("UPLOAD_FAILED", error.message);
    const url = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;

    if (kind === "avatar") {
      await withUser(user.id, (tx) => tx.update(profiles).set({ avatarUrl: url }).where(eq(profiles.id, user.id)));
    } else {
      const dealership = await getOwnDealership(user.id);
      if (!dealership) throw new AppError("NOT_FOUND");
      await withUser(user.id, (tx) =>
        tx
          .update(dealerships)
          .set(kind === "dealer-logo" ? { logoUrl: url } : { coverUrl: url })
          .where(eq(dealerships.id, dealership.id)),
      );
      revalidateTag("dealers", { expire: 0 });
    }
    return NextResponse.json({ ok: true, data: { url } });
  } catch (error) {
    const actionError = toActionError(error);
    if (actionError.code === "INTERNAL") console.error("[media-upload]", error);
    return NextResponse.json(
      { ok: false, error: actionError },
      { status: error instanceof AppError ? error.status : 500 },
    );
  }
}
