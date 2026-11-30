import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { SellWizard, type SellWizardInitial } from "@/components/sell/sell-wizard";
import { db } from "@/db";
import { vehicleImages } from "@/db/schema";
import type { AppLocale } from "@/i18n/routing";
import { getCatalog, getRegions } from "@/modules/catalog/queries";
import { getSettings } from "@/modules/settings/queries";
import { getOwnedVehicle } from "@/modules/vehicles/service";
import { AppError } from "@/server/errors";
import { requirePageUser } from "@/server/page-auth";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: PageProps<"/[locale]/sotish">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return { title: t("sellTitle"), robots: { index: false } };
}

async function loadInitial(userId: string, vehicleId: string): Promise<SellWizardInitial> {
  let v;
  try {
    v = await getOwnedVehicle(userId, vehicleId);
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
  const images = await db
    .select({ id: vehicleImages.id, urlSm: vehicleImages.urlSm, urlLg: vehicleImages.urlLg })
    .from(vehicleImages)
    .where(eq(vehicleImages.vehicleId, v.id))
    .orderBy(asc(vehicleImages.position), asc(vehicleImages.createdAt));
  return {
    vehicleId: v.id,
    number: v.number,
    status: v.status,
    rejectionReason: v.rejectionReason,
    basics: {
      brandId: v.brandId,
      modelId: v.modelId,
      year: v.year,
      trim: v.trim,
      bodyType: v.bodyType,
      condition: v.condition,
    },
    specs: v.fuelType
      ? {
          fuelType: v.fuelType,
          transmission: v.transmission ?? undefined,
          driveType: v.driveType,
          engineVolume: v.engineVolume,
          powerHp: v.powerHp,
          mileageKm: v.mileageKm,
          color: (v.color ?? undefined) as never,
          paintCondition: v.paintCondition,
          ownersCount: v.ownersCount,
          vin: v.vin,
          customsCleared: v.customsCleared,
          features: v.features as never,
        }
      : {},
    pricing: v.price
      ? {
          price: v.price,
          currency: v.currency,
          isNegotiable: v.isNegotiable,
          exchangePossible: v.exchangePossible,
          creditAvailable: v.creditAvailable,
          description: v.description,
          regionCode: v.regionCode ?? undefined,
          city: v.city,
          contactPhone: v.contactPhone ?? undefined,
          showPhone: v.showPhone,
          asDealership: Boolean(v.dealershipId),
        }
      : {},
    images,
  };
}

async function SellContent({ searchParams }: { searchParams: PageProps<"/[locale]/sotish">["searchParams"] }) {
  const sp = await searchParams;
  const id = typeof sp.id === "string" && /^[0-9a-f-]{36}$/.test(sp.id) ? sp.id : null;
  const user = await requirePageUser(id ? `/sotish?id=${id}` : "/sotish");
  const [catalog, regions, settings, initial] = await Promise.all([
    getCatalog(),
    getRegions(),
    getSettings(),
    id ? loadInitial(user.id, id) : Promise.resolve(null),
  ]);
  return (
    <SellWizard
      key={initial?.vehicleId ?? "new"}
      catalog={catalog}
      regions={regions}
      maxImages={settings.maxImagesPerListing}
      canPostAsDealer={user.dealership?.status === "verified"}
      defaultPhone={user.phone}
      initial={initial}
    />
  );
}

export default async function SellPage({ searchParams }: PageProps<"/[locale]/sotish">) {
  const t = await getTranslations("sell");
  return (
    <div className="bg-muted/40 py-10">
      <div className="container-page max-w-4xl">
        <h1 className="font-heading text-3xl font-extrabold tracking-tight">{t("title")}</h1>
        <p className="mt-1 mb-8 text-muted-foreground">{t("subtitle")}</p>
        <Suspense fallback={<div className="skeleton-shimmer h-[520px] rounded-3xl" />}>
          <SellContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
