import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/db";
import { platformSettings } from "@/db/schema";

export type PlatformSettings = {
  usdUzsRate: number;
  listingExpiryDays: number;
  maxActiveListingsUser: number;
  maxActiveListingsDealer: number;
  maxImagesPerListing: number;
  autoApproveVerifiedDealers: boolean;
  bannedWords: string[];
  supportPhone: string;
  supportEmail: string;
  maintenanceBanner: string;
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  usdUzsRate: 12800,
  listingExpiryDays: 60,
  maxActiveListingsUser: 5,
  maxActiveListingsDealer: 300,
  maxImagesPerListing: 20,
  autoApproveVerifiedDealers: true,
  bannedWords: [],
  supportPhone: "",
  supportEmail: "",
  maintenanceBanner: "",
};

const KEY_MAP: Record<string, keyof PlatformSettings> = {
  usd_uzs_rate: "usdUzsRate",
  listing_expiry_days: "listingExpiryDays",
  max_active_listings_user: "maxActiveListingsUser",
  max_active_listings_dealer: "maxActiveListingsDealer",
  max_images_per_listing: "maxImagesPerListing",
  auto_approve_verified_dealers: "autoApproveVerifiedDealers",
  banned_words: "bannedWords",
  support_phone: "supportPhone",
  support_email: "supportEmail",
  maintenance_banner: "maintenanceBanner",
};

export const SETTING_KEYS = Object.keys(KEY_MAP);

/** All platform settings (server-side only; includes private ones such as banned words). */
export async function getSettings(): Promise<PlatformSettings> {
  "use cache";
  cacheTag("settings");
  try {
    const rows = await db.select().from(platformSettings);
    cacheLife("hours");
    const result: PlatformSettings = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      const prop = KEY_MAP[row.key];
      if (prop) (result as Record<string, unknown>)[prop] = row.value;
    }
    return result;
  } catch (error) {
    // Database unreachable (e.g. during a build without DB): use defaults briefly.
    console.warn("[settings] falling back to defaults", (error as Error).message);
    cacheLife("seconds");
    return DEFAULT_SETTINGS;
  }
}

export type PublicSettings = Pick<
  PlatformSettings,
  "usdUzsRate" | "supportPhone" | "supportEmail" | "maintenanceBanner" | "maxImagesPerListing"
>;

export async function getPublicSettings(): Promise<PublicSettings> {
  const s = await getSettings();
  return {
    usdUzsRate: s.usdUzsRate,
    supportPhone: s.supportPhone,
    supportEmail: s.supportEmail,
    maintenanceBanner: s.maintenanceBanner,
    maxImagesPerListing: s.maxImagesPerListing,
  };
}
