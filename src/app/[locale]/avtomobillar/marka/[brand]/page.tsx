import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { MarketplaceView } from "@/components/marketplace/marketplace-view";
import type { AppLocale } from "@/i18n/routing";
import { alternatesFor } from "@/lib/seo";
import { getBrandBySlug } from "@/modules/catalog/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/avtomobillar/marka/[brand]">): Promise<Metadata> {
  const { locale, brand: slug } = await params;
  const brand = await getBrandBySlug(slug);
  if (!brand) return {};
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return {
    title: t("brandTitle", { brand: brand.name }),
    description: t("brandDescription", { brand: brand.name }),
    alternates: alternatesFor(`/avtomobillar/marka/${brand.slug}`, locale),
  };
}

/** Unknown brands return a real 404 (resolved before streaming). */
export const instant = false;

export default async function BrandPage({ params, searchParams }: PageProps<"/[locale]/avtomobillar/marka/[brand]">) {
  const { brand: slug } = await params;
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();
  return (
    <MarketplaceView
      searchParams={searchParams}
      lockedBrand={brand.slug}
      basePath={`/avtomobillar/marka/${brand.slug}`}
    />
  );
}
