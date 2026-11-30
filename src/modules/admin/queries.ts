import "server-only";

import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import {
  adminAuditLogs,
  brands,
  dealerships,
  moderationFlags,
  models,
  payments,
  profiles,
  reports,
  vehicleImages,
  vehicles,
} from "@/db/schema";
import { integrations } from "@/env";
import type { DealershipStatus, PaymentStatus, ReportStatus, UserRole, VehicleStatus } from "@/lib/enums";
import { vehicleSlug } from "@/lib/slug";

export const ADMIN_PAGE_SIZE = 25;

function like(q: string) {
  return `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
}

export async function getAdminStats() {
  const [[users], [listings], [openReports], [revenue], [pendingDealers], daily] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        new7: sql<number>`count(*) filter (where ${profiles.createdAt} > now() - interval '7 days')::int`,
      })
      .from(profiles),
    db
      .select({
        active: sql<number>`count(*) filter (where ${vehicles.status} = 'active')::int`,
        pending: sql<number>`count(*) filter (where ${vehicles.status} = 'pending')::int`,
      })
      .from(vehicles)
      .where(sql`${vehicles.deletedAt} is null`),
    db
      .select({ value: count() })
      .from(reports)
      .where(inArray(reports.status, ["open", "in_review"])),
    db
      .select({ value: sql<number>`coalesce(sum(${payments.amountUzs}), 0)::bigint` })
      .from(payments)
      .where(and(eq(payments.status, "paid"), gte(payments.paidAt, sql`now() - interval '30 days'`))),
    db.select({ value: count() }).from(dealerships).where(eq(dealerships.status, "pending")),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${vehicles.createdAt}), 'YYYY-MM-DD')`,
        value: sql<number>`count(*)::int`,
      })
      .from(vehicles)
      .where(gte(vehicles.createdAt, sql`current_date - 13`))
      .groupBy(sql`date_trunc('day', ${vehicles.createdAt})`),
  ]);

  const map = new Map(daily.map((d) => [d.day, d.value]));
  const series = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (13 - i));
    const key = d.toISOString().slice(0, 10);
    return { label: key, value: map.get(key) ?? 0 };
  });

  return {
    users: users ?? { total: 0, new7: 0 },
    listings: listings ?? { active: 0, pending: 0 },
    openReports: openReports?.value ?? 0,
    revenue30: Number(revenue?.value ?? 0),
    pendingDealers: pendingDealers?.value ?? 0,
    series,
    integrations: {
      redis: integrations.redis,
      meilisearch: integrations.meilisearch,
      email: integrations.email,
      sms: integrations.sms,
      click: integrations.click,
      payme: integrations.payme,
      sentry: Boolean(process.env.SENTRY_DSN),
      posthog: Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY),
    },
  };
}

export type ModerationItem = Awaited<ReturnType<typeof getModerationQueue>>[number];

export async function getModerationQueue() {
  const rows = await db
    .select({
      id: vehicles.id,
      number: vehicles.number,
      year: vehicles.year,
      trim: vehicles.trim,
      price: vehicles.price,
      currency: vehicles.currency,
      priceUsd: vehicles.priceUsd,
      mileageKm: vehicles.mileageKm,
      description: vehicles.description,
      vin: vehicles.vin,
      submittedAt: vehicles.submittedAt,
      brandName: brands.name,
      modelName: models.name,
      ownerId: vehicles.ownerId,
      ownerName: profiles.fullName,
      ownerPhone: profiles.phone,
      ownerSince: profiles.createdAt,
      dealershipName: dealerships.name,
    })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .innerJoin(profiles, eq(profiles.id, vehicles.ownerId))
    .leftJoin(dealerships, eq(dealerships.id, vehicles.dealershipId))
    .where(and(eq(vehicles.status, "pending"), sql`${vehicles.deletedAt} is null`))
    .orderBy(asc(vehicles.submittedAt))
    .limit(50);
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const [images, flags] = await Promise.all([
    db
      .select({ vehicleId: vehicleImages.vehicleId, urlSm: vehicleImages.urlSm, position: vehicleImages.position })
      .from(vehicleImages)
      .where(inArray(vehicleImages.vehicleId, ids))
      .orderBy(asc(vehicleImages.position)),
    db
      .select({ vehicleId: moderationFlags.vehicleId, kind: moderationFlags.kind, details: moderationFlags.details })
      .from(moderationFlags)
      .where(and(inArray(moderationFlags.vehicleId, ids), eq(moderationFlags.resolved, false))),
  ]);

  return rows.map((r) => ({
    ...r,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    ownerSince: r.ownerSince.toISOString(),
    images: images
      .filter((i) => i.vehicleId === r.id)
      .slice(0, 6)
      .map((i) => i.urlSm),
    flags: flags.filter((f) => f.vehicleId === r.id).map((f) => ({ kind: f.kind, details: f.details })),
  }));
}

export async function getAdminListings(params: {
  q?: string;
  status?: VehicleStatus;
  promoted?: boolean;
  page: number;
}) {
  const conditions: (SQL | undefined)[] = [
    params.status ? eq(vehicles.status, params.status) : sql`${vehicles.status} <> 'archived'`,
    params.promoted
      ? sql`(${vehicles.featuredUntil} > now() or ${vehicles.topUntil} > now() or ${vehicles.urgentUntil} > now())`
      : undefined,
    params.q
      ? /^\d{6,}$/.test(params.q)
        ? eq(vehicles.number, Number(params.q))
        : or(
            ilike(brands.name, like(params.q)),
            ilike(models.name, like(params.q)),
            ilike(profiles.fullName, like(params.q)),
          )
      : undefined,
  ];
  const where = and(...conditions.filter(Boolean));
  const base = db
    .select({
      id: vehicles.id,
      number: vehicles.number,
      status: vehicles.status,
      year: vehicles.year,
      brandName: brands.name,
      modelName: models.name,
      price: vehicles.price,
      currency: vehicles.currency,
      coverImageUrl: vehicles.coverImageUrl,
      viewsCount: vehicles.viewsCount,
      featuredUntil: vehicles.featuredUntil,
      topUntil: vehicles.topUntil,
      urgentUntil: vehicles.urgentUntil,
      ownerName: profiles.fullName,
      createdAt: vehicles.createdAt,
      featuredActive: sql<boolean>`coalesce(${vehicles.featuredUntil} > now(), false)`,
      topActive: sql<boolean>`coalesce(${vehicles.topUntil} > now(), false)`,
      urgentActive: sql<boolean>`coalesce(${vehicles.urgentUntil} > now(), false)`,
    })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .innerJoin(profiles, eq(profiles.id, vehicles.ownerId));
  const [rows, [total]] = await Promise.all([
    base
      .where(where)
      .orderBy(desc(vehicles.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((params.page - 1) * ADMIN_PAGE_SIZE),
    db
      .select({ value: count() })
      .from(vehicles)
      .innerJoin(brands, eq(brands.id, vehicles.brandId))
      .innerJoin(models, eq(models.id, vehicles.modelId))
      .innerJoin(profiles, eq(profiles.id, vehicles.ownerId))
      .where(where),
  ]);
  return {
    total: total?.value ?? 0,
    rows: rows.map((r) => ({
      ...r,
      slug: vehicleSlug({ brandName: r.brandName, modelName: r.modelName, year: r.year, number: r.number }),
      featuredUntil: r.featuredUntil?.toISOString() ?? null,
      topUntil: r.topUntil?.toISOString() ?? null,
      urgentUntil: r.urgentUntil?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getAdminUsers(params: { q?: string; role?: UserRole; status?: string; page: number }) {
  const where = and(
    params.role ? eq(profiles.role, params.role) : undefined,
    params.status ? eq(profiles.status, params.status as "active") : undefined,
    params.q
      ? or(
          ilike(profiles.fullName, like(params.q)),
          ilike(profiles.phone, like(params.q)),
          ilike(profiles.email, like(params.q)),
        )
      : undefined,
  );
  const listingCount = sql<number>`(select count(*)::int from public.vehicles v where v.owner_id = ${profiles.id} and v.deleted_at is null)`;
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: profiles.id,
        fullName: profiles.fullName,
        phone: profiles.phone,
        email: profiles.email,
        role: profiles.role,
        status: profiles.status,
        statusReason: profiles.statusReason,
        createdAt: profiles.createdAt,
        lastSeenAt: profiles.lastSeenAt,
        listings: listingCount,
      })
      .from(profiles)
      .where(where)
      .orderBy(desc(profiles.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((params.page - 1) * ADMIN_PAGE_SIZE),
    db.select({ value: count() }).from(profiles).where(where),
  ]);
  return {
    total: total?.value ?? 0,
    rows: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt?.toISOString() ?? null,
    })),
  };
}

export async function getAdminDealers(status?: DealershipStatus) {
  const rows = await db
    .select({
      id: dealerships.id,
      slug: dealerships.slug,
      name: dealerships.name,
      legalName: dealerships.legalName,
      tin: dealerships.tin,
      phone: dealerships.phone,
      email: dealerships.email,
      city: dealerships.city,
      regionCode: dealerships.regionCode,
      status: dealerships.status,
      statusReason: dealerships.statusReason,
      createdAt: dealerships.createdAt,
      ownerName: profiles.fullName,
      ownerPhone: profiles.phone,
      inventory: sql<number>`(select count(*)::int from public.vehicles v where v.dealership_id = ${dealerships.id} and v.status = 'active')`,
    })
    .from(dealerships)
    .innerJoin(profiles, eq(profiles.id, dealerships.ownerId))
    .where(status ? eq(dealerships.status, status) : undefined)
    .orderBy(sql`case ${dealerships.status} when 'pending' then 0 else 1 end`, desc(dealerships.createdAt))
    .limit(200);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

export async function getAdminReports(status?: ReportStatus) {
  const rows = await db
    .select({
      id: reports.id,
      targetType: reports.targetType,
      targetId: reports.targetId,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      resolutionNote: reports.resolutionNote,
      createdAt: reports.createdAt,
      reporterName: profiles.fullName,
      vehicleNumber: vehicles.number,
      vehicleYear: vehicles.year,
      vehicleStatus: vehicles.status,
      brandName: brands.name,
      modelName: models.name,
      targetUserName: sql<string | null>`(select p.full_name from public.profiles p where p.id = ${reports.targetId})`,
      targetDealerName: sql<string | null>`(select d.name from public.dealerships d where d.id = ${reports.targetId})`,
      targetDealerSlug: sql<string | null>`(select d.slug from public.dealerships d where d.id = ${reports.targetId})`,
    })
    .from(reports)
    .leftJoin(profiles, eq(profiles.id, reports.reporterId))
    .leftJoin(vehicles, and(eq(reports.targetType, "vehicle"), eq(vehicles.id, reports.targetId)))
    .leftJoin(brands, eq(brands.id, vehicles.brandId))
    .leftJoin(models, eq(models.id, vehicles.modelId))
    .where(status ? eq(reports.status, status) : inArray(reports.status, ["open", "in_review"]))
    .orderBy(desc(reports.createdAt))
    .limit(200);
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    vehicleSlug:
      r.vehicleNumber && r.brandName && r.modelName && r.vehicleYear
        ? vehicleSlug({ brandName: r.brandName, modelName: r.modelName, year: r.vehicleYear, number: r.vehicleNumber })
        : null,
  }));
}

export async function getAdminPayments(params: { status?: PaymentStatus; page: number }) {
  const where = params.status ? eq(payments.status, params.status) : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: payments.id,
        number: payments.number,
        provider: payments.provider,
        status: payments.status,
        amountUzs: payments.amountUzs,
        description: payments.description,
        providerTransactionId: payments.providerTransactionId,
        createdAt: payments.createdAt,
        paidAt: payments.paidAt,
        userName: profiles.fullName,
        userPhone: profiles.phone,
      })
      .from(payments)
      .innerJoin(profiles, eq(profiles.id, payments.userId))
      .where(where)
      .orderBy(desc(payments.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((params.page - 1) * ADMIN_PAGE_SIZE),
    db.select({ value: count() }).from(payments).where(where),
  ]);
  return {
    total: total?.value ?? 0,
    rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), paidAt: r.paidAt?.toISOString() ?? null })),
  };
}

export async function getAuditLogs(params: { q?: string; page: number }) {
  const where = params.q
    ? or(ilike(adminAuditLogs.action, like(params.q)), ilike(adminAuditLogs.entityId, like(params.q)))
    : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        entityType: adminAuditLogs.entityType,
        entityId: adminAuditLogs.entityId,
        metadata: adminAuditLogs.metadata,
        ip: adminAuditLogs.ip,
        createdAt: adminAuditLogs.createdAt,
        actorName: profiles.fullName,
      })
      .from(adminAuditLogs)
      .leftJoin(profiles, eq(profiles.id, adminAuditLogs.actorId))
      .where(where)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(50)
      .offset((params.page - 1) * 50),
    db.select({ value: count() }).from(adminAuditLogs).where(where),
  ]);
  return { total: total?.value ?? 0, rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
}

export async function getPromotedCount() {
  const [row] = await db
    .select({ value: count() })
    .from(vehicles)
    .where(
      and(eq(vehicles.status, "active"), isNotNull(vehicles.featuredUntil), sql`${vehicles.featuredUntil} > now()`),
    );
  return row?.value ?? 0;
}
