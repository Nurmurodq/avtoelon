/**
 * AutoSavdo database schema (Drizzle ORM).
 *
 * Tables, enums and indexes are generated into SQL migrations with drizzle-kit
 * (`pnpm db:generate`). Row Level Security policies, triggers, storage buckets
 * and helper functions live in hand-written SQL migrations under
 * `supabase/migrations` because they depend on Supabase-specific schemas.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  check,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

import * as E from "@/lib/enums";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

/* -------------------------------------------------------------------------- */
/*                                    Enums                                   */
/* -------------------------------------------------------------------------- */

export const userRole = pgEnum("user_role", E.USER_ROLES);
export const accountStatus = pgEnum("account_status", E.ACCOUNT_STATUSES);
export const vehicleStatus = pgEnum("vehicle_status", E.VEHICLE_STATUSES);
export const fuelType = pgEnum("fuel_type", E.FUEL_TYPE_VALUES);
export const transmissionType = pgEnum("transmission_type", E.TRANSMISSION_VALUES);
export const bodyType = pgEnum("body_type", E.BODY_TYPE_VALUES);
export const driveType = pgEnum("drive_type", E.DRIVE_TYPE_VALUES);
export const vehicleCondition = pgEnum("vehicle_condition", E.CONDITION_VALUES);
export const paintCondition = pgEnum("paint_condition", E.PAINT_CONDITION_VALUES);
export const currency = pgEnum("currency", E.CURRENCIES);
export const dealershipStatus = pgEnum("dealership_status", E.DEALERSHIP_STATUSES);
export const reportTarget = pgEnum("report_target", E.REPORT_TARGETS);
export const reportReason = pgEnum("report_reason", E.REPORT_REASONS);
export const reportStatus = pgEnum("report_status", E.REPORT_STATUSES);
export const moderationActionType = pgEnum("moderation_action_type", E.MODERATION_ACTIONS);
export const moderationFlagKind = pgEnum("moderation_flag_kind", E.MODERATION_FLAG_KINDS);
export const notificationType = pgEnum("notification_type", E.NOTIFICATION_TYPES);
export const paymentProvider = pgEnum("payment_provider", E.PAYMENT_PROVIDERS);
export const paymentStatus = pgEnum("payment_status", E.PAYMENT_STATUSES);
export const promotionType = pgEnum("promotion_type", E.PROMOTION_TYPES);
export const promotionSource = pgEnum("promotion_source", E.PROMOTION_SOURCES);

/* -------------------------------------------------------------------------- */
/*                               Users & profiles                             */
/* -------------------------------------------------------------------------- */

export const regions = pgTable("regions", {
  code: text("code").primaryKey(),
  nameUz: text("name_uz").notNull(),
  nameRu: text("name_ru").notNull(),
  nameEn: text("name_en").notNull(),
  sortOrder: smallint("sort_order").notNull().default(0),
});

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    fullName: text("full_name"),
    phone: text("phone"),
    email: text("email"),
    avatarUrl: text("avatar_url"),
    bio: text("bio"),
    telegram: text("telegram"),
    regionCode: text("region_code").references(() => regions.code, { onDelete: "set null" }),
    city: text("city"),
    locale: text("locale").notNull().default("uz"),
    role: userRole("role").notNull().default("user"),
    status: accountStatus("status").notNull().default("active"),
    statusReason: text("status_reason"),
    emailNotifications: boolean("email_notifications").notNull().default(true),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("profiles_role_idx").on(t.role),
    index("profiles_phone_idx").on(t.phone),
    check("profiles_full_name_len", sql`char_length(${t.fullName}) <= 80`),
    check("profiles_bio_len", sql`char_length(${t.bio}) <= 500`),
  ],
);

/** Read-only view exposing non-sensitive profile columns (defined in the security migration). */
export const publicProfiles = pgView("public_profiles", {
  id: uuid("id").notNull(),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  regionCode: text("region_code"),
  city: text("city"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
}).existing();

/* -------------------------------------------------------------------------- */
/*                               Brands & models                              */
/* -------------------------------------------------------------------------- */

export const brands = pgTable(
  "brands",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    country: text("country"),
    logoUrl: text("logo_url"),
    isPopular: boolean("is_popular").notNull().default(false),
    sortOrder: smallint("sort_order").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("brands_slug_key").on(t.slug)],
);

export const models = pgTable(
  "models",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    brandId: integer("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    defaultBodyType: bodyType("default_body_type"),
    isPopular: boolean("is_popular").notNull().default(false),
    sortOrder: smallint("sort_order").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("models_brand_slug_key").on(t.brandId, t.slug), index("models_brand_idx").on(t.brandId)],
);

/* -------------------------------------------------------------------------- */
/*                                 Dealerships                                */
/* -------------------------------------------------------------------------- */

export const dealerships = pgTable(
  "dealerships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    legalName: text("legal_name"),
    tin: text("tin"),
    description: text("description"),
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    phone: text("phone").notNull(),
    email: text("email"),
    website: text("website"),
    telegram: text("telegram"),
    regionCode: text("region_code")
      .notNull()
      .references(() => regions.code),
    city: text("city"),
    address: text("address"),
    workingHours: text("working_hours"),
    status: dealershipStatus("status").notNull().default("pending"),
    statusReason: text("status_reason"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("dealerships_slug_key").on(t.slug),
    uniqueIndex("dealerships_owner_key").on(t.ownerId),
    index("dealerships_status_idx").on(t.status),
    check("dealerships_tin_format", sql`${t.tin} is null or ${t.tin} ~ '^[0-9]{9}$'`),
    check("dealerships_description_len", sql`char_length(${t.description}) <= 3000`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                                  Vehicles                                  */
/* -------------------------------------------------------------------------- */

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull().generatedAlwaysAsIdentity({ startWith: 100001 }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    dealershipId: uuid("dealership_id").references(() => dealerships.id, { onDelete: "set null" }),
    brandId: integer("brand_id")
      .notNull()
      .references(() => brands.id),
    modelId: integer("model_id")
      .notNull()
      .references(() => models.id),
    trim: text("trim"),
    year: smallint("year").notNull(),
    mileageKm: integer("mileage_km").notNull().default(0),
    price: bigint("price", { mode: "number" }),
    currency: currency("currency").notNull().default("USD"),
    priceUsd: integer("price_usd"),
    isNegotiable: boolean("is_negotiable").notNull().default(false),
    exchangePossible: boolean("exchange_possible").notNull().default(false),
    creditAvailable: boolean("credit_available").notNull().default(false),
    bodyType: bodyType("body_type").notNull(),
    fuelType: fuelType("fuel_type"),
    transmission: transmissionType("transmission"),
    driveType: driveType("drive_type").notNull().default("fwd"),
    condition: vehicleCondition("condition").notNull().default("used"),
    paintCondition: paintCondition("paint_condition").notNull().default("original"),
    engineVolume: numeric("engine_volume", { precision: 3, scale: 1, mode: "number" }),
    powerHp: smallint("power_hp"),
    color: text("color"),
    ownersCount: smallint("owners_count"),
    vin: text("vin"),
    customsCleared: boolean("customs_cleared").notNull().default(true),
    description: text("description"),
    features: text("features")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    regionCode: text("region_code").references(() => regions.code),
    city: text("city"),
    contactPhone: text("contact_phone"),
    showPhone: boolean("show_phone").notNull().default(true),
    status: vehicleStatus("status").notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    coverImageUrl: text("cover_image_url"),
    imagesCount: smallint("images_count").notNull().default(0),
    viewsCount: integer("views_count").notNull().default(0),
    favoritesCount: integer("favorites_count").notNull().default(0),
    phoneRevealsCount: integer("phone_reveals_count").notNull().default(0),
    featuredUntil: timestamp("featured_until", { withTimezone: true }),
    topUntil: timestamp("top_until", { withTimezone: true }),
    urgentUntil: timestamp("urgent_until", { withTimezone: true }),
    bumpedAt: timestamp("bumped_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    soldAt: timestamp("sold_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    fingerprint: text("fingerprint"),
    searchVector: tsvector("search_vector"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("vehicles_number_key").on(t.number),
    index("vehicles_owner_idx").on(t.ownerId, t.status),
    index("vehicles_dealership_idx")
      .on(t.dealershipId)
      .where(sql`${t.dealershipId} is not null`),
    index("vehicles_active_published_idx")
      .on(t.publishedAt.desc())
      .where(sql`${t.status} = 'active' and ${t.deletedAt} is null`),
    index("vehicles_active_brand_model_idx")
      .on(t.brandId, t.modelId)
      .where(sql`${t.status} = 'active' and ${t.deletedAt} is null`),
    index("vehicles_active_price_idx")
      .on(t.priceUsd)
      .where(sql`${t.status} = 'active'`),
    index("vehicles_active_year_idx")
      .on(t.year)
      .where(sql`${t.status} = 'active'`),
    index("vehicles_active_mileage_idx")
      .on(t.mileageKm)
      .where(sql`${t.status} = 'active'`),
    index("vehicles_active_region_idx")
      .on(t.regionCode)
      .where(sql`${t.status} = 'active'`),
    index("vehicles_featured_idx")
      .on(t.featuredUntil)
      .where(sql`${t.featuredUntil} is not null`),
    index("vehicles_top_idx")
      .on(t.topUntil)
      .where(sql`${t.topUntil} is not null`),
    index("vehicles_status_submitted_idx").on(t.status, t.submittedAt),
    index("vehicles_vin_idx")
      .on(t.vin)
      .where(sql`${t.vin} is not null`),
    index("vehicles_fingerprint_idx").on(t.fingerprint),
    index("vehicles_search_idx").using("gin", t.searchVector),
    check(
      "vehicles_complete_unless_draft",
      sql`${t.status} = 'draft' or (${t.price} is not null and ${t.priceUsd} is not null and ${t.fuelType} is not null and ${t.transmission} is not null and ${t.color} is not null and ${t.regionCode} is not null)`,
    ),
    check("vehicles_year_range", sql`${t.year} between 1950 and 2100`),
    check("vehicles_mileage_range", sql`${t.mileageKm} between 0 and 3000000`),
    check("vehicles_price_positive", sql`${t.price} > 0 and ${t.priceUsd} >= 0`),
    check("vehicles_engine_range", sql`${t.engineVolume} is null or ${t.engineVolume} between 0.1 and 12`),
    check("vehicles_power_range", sql`${t.powerHp} is null or ${t.powerHp} between 1 and 2500`),
    check("vehicles_owners_range", sql`${t.ownersCount} is null or ${t.ownersCount} between 0 and 30`),
    check("vehicles_vin_format", sql`${t.vin} is null or ${t.vin} ~ '^[A-HJ-NPR-Z0-9]{17}$'`),
    check("vehicles_description_len", sql`char_length(${t.description}) <= 4000`),
    check("vehicles_trim_len", sql`char_length(${t.trim}) <= 60`),
  ],
);

export const vehicleImages = pgTable(
  "vehicle_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    storagePath: text("storage_path").notNull(),
    urlLg: text("url_lg").notNull(),
    urlSm: text("url_sm").notNull(),
    width: smallint("width").notNull(),
    height: smallint("height").notNull(),
    position: smallint("position").notNull().default(0),
    dhash: bigint("dhash", { mode: "bigint" }),
    blurDataUrl: text("blur_data_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("vehicle_images_vehicle_idx").on(t.vehicleId, t.position),
    index("vehicle_images_dhash_idx").on(t.dhash),
  ],
);

export const vehicleDailyStats = pgTable(
  "vehicle_daily_stats",
  {
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    views: integer("views").notNull().default(0),
    phoneReveals: integer("phone_reveals").notNull().default(0),
    favorites: integer("favorites").notNull().default(0),
    messages: integer("messages").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.vehicleId, t.day] })],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.vehicleId] }), index("favorites_vehicle_idx").on(t.vehicleId)],
);

/* -------------------------------------------------------------------------- */
/*                                  Messaging                                 */
/* -------------------------------------------------------------------------- */

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    lastMessagePreview: text("last_message_preview"),
    lastSenderId: uuid("last_sender_id"),
    buyerLastReadAt: timestamp("buyer_last_read_at", { withTimezone: true }),
    sellerLastReadAt: timestamp("seller_last_read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("conversations_vehicle_buyer_key").on(t.vehicleId, t.buyerId),
    index("conversations_buyer_idx").on(t.buyerId, t.lastMessageAt.desc()),
    index("conversations_seller_idx").on(t.sellerId, t.lastMessageAt.desc()),
    check("conversations_distinct_participants", sql`${t.buyerId} <> ${t.sellerId}`),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("messages_conversation_idx").on(t.conversationId, t.createdAt.desc()),
    check("messages_body_len", sql`char_length(${t.body}) between 1 and 2000`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                                Notifications                               */
/* -------------------------------------------------------------------------- */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: notificationType("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId, t.createdAt.desc()),
    index("notifications_unread_idx")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                            Reports & moderation                            */
/* -------------------------------------------------------------------------- */

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id").references(() => profiles.id, { onDelete: "set null" }),
    targetType: reportTarget("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reason: reportReason("reason").notNull(),
    details: text("details"),
    status: reportStatus("status").notNull().default("open"),
    handledBy: uuid("handled_by").references(() => profiles.id, { onDelete: "set null" }),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("reports_status_idx").on(t.status, t.createdAt.desc()),
    index("reports_target_idx").on(t.targetType, t.targetId),
    uniqueIndex("reports_open_unique")
      .on(t.reporterId, t.targetType, t.targetId)
      .where(sql`${t.status} in ('open', 'in_review')`),
    check("reports_details_len", sql`char_length(${t.details}) <= 1000`),
  ],
);

export const moderationActions = pgTable(
  "moderation_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    moderatorId: uuid("moderator_id").references(() => profiles.id, { onDelete: "set null" }),
    action: moderationActionType("action").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("moderation_actions_vehicle_idx").on(t.vehicleId, t.createdAt.desc())],
);

export const moderationFlags = pgTable(
  "moderation_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    kind: moderationFlagKind("kind").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    resolved: boolean("resolved").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("moderation_flags_vehicle_idx")
      .on(t.vehicleId)
      .where(sql`${t.resolved} = false`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                           Promotions & payments                            */
/* -------------------------------------------------------------------------- */

export type LocalizedText = { uz: string; ru: string; en: string };

export const promotionPlans = pgTable(
  "promotion_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    type: promotionType("type").notNull(),
    name: jsonb("name").$type<LocalizedText>().notNull(),
    description: jsonb("description").$type<LocalizedText>().notNull(),
    durationDays: smallint("duration_days").notNull(),
    priceUzs: integer("price_uzs").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: smallint("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("promotion_plans_code_key").on(t.code),
    check("promotion_plans_duration", sql`${t.durationDays} between 1 and 365`),
    check("promotion_plans_price", sql`${t.priceUzs} >= 1000`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull().generatedAlwaysAsIdentity({ startWith: 500001 }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: paymentProvider("provider").notNull(),
    status: paymentStatus("status").notNull().default("pending"),
    amountUzs: bigint("amount_uzs", { mode: "number" }).notNull(),
    planId: uuid("plan_id").references(() => promotionPlans.id, { onDelete: "set null" }),
    vehicleId: uuid("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
    description: text("description"),
    providerTransactionId: text("provider_transaction_id"),
    providerState: smallint("provider_state"),
    providerCreateTime: bigint("provider_create_time", { mode: "number" }),
    providerPerformTime: bigint("provider_perform_time", { mode: "number" }),
    providerCancelTime: bigint("provider_cancel_time", { mode: "number" }),
    cancelReason: smallint("cancel_reason"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("payments_number_key").on(t.number),
    uniqueIndex("payments_provider_tx_key")
      .on(t.provider, t.providerTransactionId)
      .where(sql`${t.providerTransactionId} is not null`),
    index("payments_user_idx").on(t.userId, t.createdAt.desc()),
    index("payments_status_idx").on(t.status, t.createdAt.desc()),
    check("payments_amount_positive", sql`${t.amountUzs} > 0`),
  ],
);

export const vehiclePromotions = pgTable(
  "vehicle_promotions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => promotionPlans.id, { onDelete: "set null" }),
    type: promotionType("type").notNull(),
    source: promotionSource("source").notNull(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    endNotifiedAt: timestamp("end_notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("vehicle_promotions_vehicle_idx").on(t.vehicleId, t.endsAt.desc()),
    index("vehicle_promotions_active_idx").on(t.endsAt),
    uniqueIndex("vehicle_promotions_payment_key")
      .on(t.paymentId)
      .where(sql`${t.paymentId} is not null`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                          Administration & settings                         */
/* -------------------------------------------------------------------------- */

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("admin_audit_logs_created_idx").on(t.createdAt.desc()),
    index("admin_audit_logs_actor_idx").on(t.actorId, t.createdAt.desc()),
    index("admin_audit_logs_entity_idx").on(t.entityType, t.entityId),
  ],
);

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  isPublic: boolean("is_public").notNull().default(false),
  description: text("description"),
  updatedBy: uuid("updated_by").references(() => profiles.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------------------------- */
/*                                Inferred types                              */
/* -------------------------------------------------------------------------- */

export type Profile = typeof profiles.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type Model = typeof models.$inferSelect;
export type Region = typeof regions.$inferSelect;
export type Vehicle = typeof vehicles.$inferSelect;
export type NewVehicle = typeof vehicles.$inferInsert;
export type VehicleImage = typeof vehicleImages.$inferSelect;
export type Dealership = typeof dealerships.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type PromotionPlan = typeof promotionPlans.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type VehiclePromotion = typeof vehiclePromotions.$inferSelect;
export type AuditLog = typeof adminAuditLogs.$inferSelect;

export type {
  AccountStatus,
  BodyType,
  Currency,
  DealershipStatus,
  DriveType,
  FuelType,
  NotificationType,
  PaintCondition,
  PaymentProvider,
  PaymentStatus,
  PromotionType,
  ReportReason,
  ReportStatus,
  ReportTarget,
  TransmissionType,
  UserRole,
  VehicleCondition,
  VehicleStatus,
} from "@/lib/enums";
