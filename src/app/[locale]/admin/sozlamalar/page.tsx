import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { ReindexButton } from "@/components/admin/admin-controls";
import { CatalogForms, SettingsForm } from "@/components/admin/admin-forms";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { db } from "@/db";
import { platformSettings } from "@/db/schema";
import { getCatalog } from "@/modules/catalog/queries";
import { DEFAULT_SETTINGS, type PlatformSettings } from "@/modules/settings/queries";
import { requirePageStaff } from "@/server/page-auth";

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

async function Settings() {
  await requirePageStaff("/admin/sozlamalar", "admin");
  // Read fresh values (bypassing the settings cache) for editing.
  const [t, rows, catalog] = await Promise.all([
    getTranslations("admin"),
    db.select().from(platformSettings),
    getCatalog(),
  ]);
  const settings: PlatformSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    const k = KEY_MAP[r.key];
    if (k) (settings as Record<string, unknown>)[k] = r.value;
  }
  return (
    <>
      <PageHeader title={t("settingsTitle")} actions={<ReindexButton />} />
      <section className="rounded-2xl border border-border/70 bg-card p-6 shadow-card">
        <SettingsForm settings={settings} />
      </section>
      <section className="mt-6 rounded-2xl border border-border/70 bg-card p-6 shadow-card">
        <h2 className="mb-4 font-heading text-lg font-bold">{t("catalogTitle")}</h2>
        <CatalogForms brands={catalog.map((b) => ({ id: b.id, name: b.name }))} />
      </section>
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Settings />
    </Suspense>
  );
}
