/**
 * Enum value lists shared by the database schema (pgEnum), validation and the
 * UI. Dependency-free so client bundles never import Drizzle.
 */
export const USER_ROLES = ["user", "moderator", "admin"] as const;
export const ACCOUNT_STATUSES = ["active", "suspended", "banned"] as const;
export const VEHICLE_STATUSES = [
  "draft",
  "pending",
  "active",
  "rejected",
  "paused",
  "sold",
  "expired",
  "archived",
] as const;
export const FUEL_TYPE_VALUES = ["petrol", "diesel", "gas", "petrol_gas", "hybrid", "electric"] as const;
export const TRANSMISSION_VALUES = ["manual", "automatic", "robot", "cvt"] as const;
export const BODY_TYPE_VALUES = [
  "sedan",
  "hatchback",
  "liftback",
  "wagon",
  "suv",
  "crossover",
  "minivan",
  "pickup",
  "coupe",
  "convertible",
  "van",
] as const;
export const DRIVE_TYPE_VALUES = ["fwd", "rwd", "awd"] as const;
export const CONDITION_VALUES = ["new", "used", "damaged"] as const;
export const PAINT_CONDITION_VALUES = ["original", "minor_touchups", "partially_painted", "fully_painted"] as const;
export const CURRENCIES = ["UZS", "USD"] as const;
export const DEALERSHIP_STATUSES = ["pending", "verified", "rejected", "suspended"] as const;
export const REPORT_TARGETS = ["vehicle", "user", "dealership", "message"] as const;
export const REPORT_REASONS = [
  "fraud",
  "spam",
  "wrong_info",
  "duplicate",
  "already_sold",
  "offensive",
  "prohibited",
  "other",
] as const;
export const REPORT_STATUSES = ["open", "in_review", "resolved", "dismissed"] as const;
export const MODERATION_ACTIONS = ["approve", "reject", "block", "restore", "flag"] as const;
export const MODERATION_FLAG_KINDS = [
  "possible_duplicate",
  "vin_duplicate",
  "banned_words",
  "price_anomaly",
  "contact_in_text",
] as const;
export const NOTIFICATION_TYPES = [
  "listing_approved",
  "listing_rejected",
  "listing_expired",
  "new_message",
  "payment_succeeded",
  "promotion_started",
  "promotion_ended",
  "dealership_verified",
  "dealership_rejected",
  "report_resolved",
  "system",
] as const;
export const PAYMENT_PROVIDERS = ["click", "payme"] as const;
export const PAYMENT_STATUSES = ["pending", "processing", "paid", "cancelled", "failed", "refunded"] as const;
export const PROMOTION_TYPES = ["featured", "top", "urgent"] as const;
export const PROMOTION_SOURCES = ["purchase", "admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];
export type FuelType = (typeof FUEL_TYPE_VALUES)[number];
export type TransmissionType = (typeof TRANSMISSION_VALUES)[number];
export type BodyType = (typeof BODY_TYPE_VALUES)[number];
export type DriveType = (typeof DRIVE_TYPE_VALUES)[number];
export type VehicleCondition = (typeof CONDITION_VALUES)[number];
export type PaintCondition = (typeof PAINT_CONDITION_VALUES)[number];
export type Currency = (typeof CURRENCIES)[number];
export type DealershipStatus = (typeof DEALERSHIP_STATUSES)[number];
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PromotionType = (typeof PROMOTION_TYPES)[number];
