import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { MarketplaceView } from "@/components/marketplace/marketplace-view";
import type { AppLocale } from "@/i18n/routing";
import { alternatesFor } from "@/lib/seo";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/[locale]/avtomobillar">): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  // Filtered result pages are not indexed separately (brand landing pages are).
  const filtered = Object.keys(sp).some((k) => k !== "page");
  return {
    title: t("carsTitle"),
    description: t("carsDescription"),
    alternates: alternatesFor("/avtomobillar", locale),
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default function CarsPage({ searchParams }: PageProps<"/[locale]/avtomobillar">) {
  return <MarketplaceView searchParams={searchParams} basePath="/avtomobillar" />;
}
