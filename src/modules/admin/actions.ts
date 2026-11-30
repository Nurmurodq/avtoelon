"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  brands,
  dealerships,
  models,
  platformSettings,
  profiles,
  promotionPlans,
  reports,
  vehicles,
} from "@/db/schema";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { ACCOUNT_STATUSES, BODY_TYPE_VALUES, PROMOTION_TYPES, REPORT_STATUSES, USER_ROLES } from "@/lib/enums";
import { slugify } from "@/lib/slug";
import { logAudit } from "@/modules/audit/log";
import { approveVehicle, blockVehicle, rejectVehicle } from "@/modules/moderation/service";
import { notify } from "@/modules/notifications/service";
import { grantPromotion, revokePromotion } from "@/modules/payments/service";
import { reindexAllVehicles, syncVehiclesToSearch } from "@/modules/search/documents";
import { SETTING_KEYS } from "@/modules/settings/queries";
import { invalidateTag, invalidateVehicleCaches } from "@/modules/vehicles/cache";
import { createAction } from "@/server/action";
import { invalidateNamespace } from "@/server/cache";
import { AppError } from "@/server/errors";

const reason = z.string().trim().min(3, { message: "too_short" }).max(500, { message: "too_long" });

/* ------------------------------------------------------------- Moderation */

export const approveVehicleAction = createAction(
  { auth: "staff", rateLimit: "admin", schema: z.object({ vehicleId: z.string().uuid() }) },
  async ({ vehicleId }, { user }) => {
    await approveVehicle(vehicleId, user.id);
    return { ok: true };
  },
);

export const rejectVehicleAction = createAction(
  { auth: "staff", rateLimit: "admin", schema: z.object({ vehicleId: z.string().uuid(), reason }) },
  async ({ vehicleId, reason: r }, { user }) => {
    await rejectVehicle(vehicleId, user.id, r);
    return { ok: true };
  },
);

export const blockVehicleAction = createAction(
  { auth: "staff", rateLimit: "admin", schema: z.object({ vehicleId: z.string().uuid(), reason }) },
  async ({ vehicleId, reason: r }, { user }) => {
    await blockVehicle(vehicleId, user.id, r);
    return { ok: true };
  },
);

/* ------------------------------------------------------------- Promotions */

export const grantPromotionAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({
      vehicleId: z.string().uuid(),
      type: z.enum(PROMOTION_TYPES),
      days: z.coerce.number().int().min(1).max(365),
    }),
  },
  async ({ vehicleId, type, days }, { user }) => {
    const [v] = await db.select({ status: vehicles.status }).from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
    if (!v || v.status !== "active") throw new AppError("INVALID_STATE");
    await grantPromotion(user.id, vehicleId, type, days);
    return { ok: true };
  },
);

export const revokePromotionAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({ vehicleId: z.string().uuid(), type: z.enum(PROMOTION_TYPES) }),
  },
  async ({ vehicleId, type }, { user }) => {
    await revokePromotion(user.id, vehicleId, type);
    return { ok: true };
  },
);

/* ------------------------------------------------------------------ Users */

export const updateUserRoleAction = createAction(
  { auth: "admin", rateLimit: "admin", schema: z.object({ userId: z.string().uuid(), role: z.enum(USER_ROLES) }) },
  async ({ userId, role }, { user }) => {
    if (userId === user.id) throw new AppError("FORBIDDEN", "Cannot change own role");
    const [before] = await db.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, userId)).limit(1);
    if (!before) throw new AppError("NOT_FOUND");
    await db.update(profiles).set({ role }).where(eq(profiles.id, userId));
    await logAudit({
      actorId: user.id,
      action: "user.role",
      entityType: "user",
      entityId: userId,
      metadata: { from: before.role, to: role },
    });
    return { ok: true };
  },
);

export const updateUserStatusAction = createAction(
  {
    auth: "staff",
    rateLimit: "admin",
    schema: z.object({
      userId: z.string().uuid(),
      status: z.enum(ACCOUNT_STATUSES),
      reason: z.string().trim().max(500).optional(),
    }),
  },
  async ({ userId, status, reason: r }, { user }) => {
    if (userId === user.id) throw new AppError("FORBIDDEN");
    const [target] = await db.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, userId)).limit(1);
    if (!target) throw new AppError("NOT_FOUND");
    // Moderators cannot act on staff accounts; only admins may ban.
    if (target.role !== "user" && user.role !== "admin") throw new AppError("FORBIDDEN");
    if (status === "banned" && user.role !== "admin") throw new AppError("FORBIDDEN");

    await db
      .update(profiles)
      .set({ status, statusReason: status === "active" ? null : (r ?? null) })
      .where(eq(profiles.id, userId));

    // The profile status already blocks the account (RLS + server checks). With the service-role
    // key configured, existing sessions are revoked immediately as well.
    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase.auth.admin
        .updateUserById(userId, { ban_duration: status === "banned" ? "876000h" : "none" })
        .catch((error: unknown) => console.warn("[admin] session revocation failed", error));
    }
    // Hide their live listings.
    if (status !== "active") {
      const paused = await db
        .update(vehicles)
        .set({ status: "paused" })
        .where(and(eq(vehicles.ownerId, userId), eq(vehicles.status, "active")))
        .returning({ id: vehicles.id, number: vehicles.number });
      if (paused.length) {
        await invalidateVehicleCaches(paused.map((p) => p.number));
        await syncVehiclesToSearch(paused.map((p) => p.id));
      }
    }
    await logAudit({
      actorId: user.id,
      action: `user.${status}`,
      entityType: "user",
      entityId: userId,
      metadata: { reason: r ?? null },
    });
    return { ok: true };
  },
);

/* ------------------------------------------------------------ Dealerships */

export const reviewDealershipAction = createAction(
  {
    auth: "staff",
    rateLimit: "admin",
    schema: z.object({
      dealershipId: z.string().uuid(),
      decision: z.enum(["verify", "reject", "suspend"]),
      reason: z.string().trim().max(500).optional(),
    }),
  },
  async ({ dealershipId, decision, reason: r }, { user }) => {
    if (decision !== "verify" && (!r || r.length < 3))
      throw new AppError("VALIDATION", undefined, { fields: { reason: ["too_short"] } });
    const status = decision === "verify" ? "verified" : decision === "reject" ? "rejected" : "suspended";
    const [d] = await db
      .update(dealerships)
      .set({
        status,
        statusReason: decision === "verify" ? null : r,
        verifiedAt: decision === "verify" ? sql`now()` : null,
      })
      .where(eq(dealerships.id, dealershipId))
      .returning({ ownerId: dealerships.ownerId, name: dealerships.name, slug: dealerships.slug });
    if (!d) throw new AppError("NOT_FOUND");
    await logAudit({
      actorId: user.id,
      action: `dealership.${decision}`,
      entityType: "dealership",
      entityId: dealershipId,
      metadata: { reason: r ?? null },
    });
    await notify({
      userId: d.ownerId,
      type: decision === "verify" ? "dealership_verified" : "dealership_rejected",
      params: { name: d.name, reason: r ?? "" },
      link: "/kabinet/diler",
      email: true,
    });
    await invalidateTag("dealers");
    await invalidateTag(`dealer:${d.slug}`);
    // Dealer badges appear on listings → refresh listing caches & index.
    const inv = await db
      .select({ id: vehicles.id, number: vehicles.number })
      .from(vehicles)
      .where(eq(vehicles.dealershipId, dealershipId));
    if (inv.length) {
      await invalidateVehicleCaches(inv.map((v) => v.number));
      await syncVehiclesToSearch(inv.map((v) => v.id));
    }
    return { ok: true };
  },
);

/* ---------------------------------------------------------------- Reports */

export const updateReportAction = createAction(
  {
    auth: "staff",
    rateLimit: "admin",
    schema: z.object({
      reportId: z.string().uuid(),
      status: z.enum(REPORT_STATUSES),
      note: z.string().trim().max(1000).optional(),
    }),
  },
  async ({ reportId, status, note }, { user }) => {
    const [r] = await db
      .update(reports)
      .set({ status, resolutionNote: note ?? null, handledBy: user.id, handledAt: sql`now()` })
      .where(eq(reports.id, reportId))
      .returning({ reporterId: reports.reporterId });
    if (!r) throw new AppError("NOT_FOUND");
    await logAudit({
      actorId: user.id,
      action: `report.${status}`,
      entityType: "report",
      entityId: reportId,
      metadata: { note: note ?? null },
    });
    if (status === "resolved" && r.reporterId) {
      await notify({ userId: r.reporterId, type: "report_resolved", link: null });
    }
    return { ok: true };
  },
);

/* ------------------------------------------------------------------ Plans */

const localized = z.object({
  uz: z.string().trim().min(2).max(120),
  ru: z.string().trim().min(2).max(120),
  en: z.string().trim().min(2).max(120),
});

export const savePlanAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({
      id: z.string().uuid().optional(),
      code: z
        .string()
        .trim()
        .regex(/^[a-z0-9-]{2,40}$/, { message: "invalid" }),
      type: z.enum(PROMOTION_TYPES),
      name: localized,
      description: localized,
      durationDays: z.coerce.number().int().min(1).max(365),
      priceUzs: z.coerce.number().int().min(1000).max(100_000_000),
      isActive: z.boolean(),
      sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
    }),
  },
  async ({ id, ...values }, { user }) => {
    if (id) await db.update(promotionPlans).set(values).where(eq(promotionPlans.id, id));
    else await db.insert(promotionPlans).values(values);
    await logAudit({
      actorId: user.id,
      action: id ? "plan.update" : "plan.create",
      entityType: "plan",
      entityId: values.code,
      metadata: values,
    });
    await invalidateTag("plans");
    return { ok: true };
  },
);

/* --------------------------------------------------------------- Settings */

export const updateSettingsAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({
      usdUzsRate: z.coerce.number().min(1000).max(100000),
      listingExpiryDays: z.coerce.number().int().min(7).max(365),
      maxActiveListingsUser: z.coerce.number().int().min(1).max(100),
      maxActiveListingsDealer: z.coerce.number().int().min(1).max(10000),
      maxImagesPerListing: z.coerce.number().int().min(1).max(40),
      autoApproveVerifiedDealers: z.boolean(),
      bannedWords: z.string().max(5000),
      supportPhone: z.string().trim().max(30),
      supportEmail: z.string().trim().max(120),
      maintenanceBanner: z.string().trim().max(300),
    }),
  },
  async (input, { user }) => {
    const values: Record<string, unknown> = {
      usd_uzs_rate: input.usdUzsRate,
      listing_expiry_days: input.listingExpiryDays,
      max_active_listings_user: input.maxActiveListingsUser,
      max_active_listings_dealer: input.maxActiveListingsDealer,
      max_images_per_listing: input.maxImagesPerListing,
      auto_approve_verified_dealers: input.autoApproveVerifiedDealers,
      banned_words: input.bannedWords
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean)
        .slice(0, 300),
      support_phone: input.supportPhone,
      support_email: input.supportEmail,
      maintenance_banner: input.maintenanceBanner,
    };
    await db.transaction(async (tx) => {
      for (const [key, value] of Object.entries(values)) {
        if (!SETTING_KEYS.includes(key)) continue;
        await tx
          .insert(platformSettings)
          .values({ key, value, updatedBy: user.id })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: { value, updatedBy: user.id, updatedAt: sql`now()` },
          });
      }
      await logAudit({ actorId: user.id, action: "settings.update", entityType: "settings", metadata: values }, tx);
    });
    await invalidateTag("settings");
    await invalidateNamespace("settings");
    return { ok: true };
  },
);

export const reindexSearchAction = createAction({ auth: "admin", rateLimit: "admin" }, async (_input, { user }) => {
  const res = await reindexAllVehicles();
  await logAudit({ actorId: user.id, action: "search.reindex", entityType: "search", metadata: res });
  return res;
});

/* ---------------------------------------------------------------- Catalog */

export const addBrandAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({
      name: z.string().trim().min(1).max(60),
      country: z.string().trim().max(60).optional(),
      isPopular: z.boolean().default(false),
    }),
  },
  async ({ name, country, isPopular }, { user }) => {
    const slug = slugify(name);
    if (!slug) throw new AppError("VALIDATION");
    await db.insert(brands).values({ name, slug, country: country || null, isPopular });
    await logAudit({ actorId: user.id, action: "catalog.brand.create", entityType: "brand", entityId: slug });
    await invalidateTag("catalog");
    return { ok: true };
  },
);

export const addModelAction = createAction(
  {
    auth: "admin",
    rateLimit: "admin",
    schema: z.object({
      brandId: z.coerce.number().int().positive(),
      name: z.string().trim().min(1).max(60),
      bodyType: z.enum(BODY_TYPE_VALUES).optional(),
    }),
  },
  async ({ brandId, name, bodyType }, { user }) => {
    const slug = slugify(name);
    if (!slug) throw new AppError("VALIDATION");
    await db.insert(models).values({ brandId, name, slug, defaultBodyType: bodyType ?? null });
    await logAudit({
      actorId: user.id,
      action: "catalog.model.create",
      entityType: "model",
      entityId: `${brandId}/${slug}`,
    });
    await invalidateTag("catalog");
    return { ok: true };
  },
);
