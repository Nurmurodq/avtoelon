import { BadgeCheck, Calendar, Check, Clock, Eye, Fuel, Gauge, MapPin, Settings2, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ContactActions } from "@/components/vehicles/contact-card";
import { FavoriteButton } from "@/components/vehicles/favorite-button";
import { Gallery } from "@/components/vehicles/gallery";
import { ReportButton, ShareButton, ViewTracker } from "@/components/vehicles/listing-tools";
import { Price } from "@/components/vehicles/price";
import { PromoBadges } from "@/components/vehicles/promo-badges";
import { TimeAgo } from "@/components/vehicles/time-ago";
import { VehicleCard, VehicleGrid, VehicleGridSkeleton } from "@/components/vehicles/vehicle-card";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatDate, formatEngine, formatMileage, formatPrice, groupDigits } from "@/lib/format";
import { alternatesFor, localizedUrl } from "@/lib/seo";
import { parseVehicleNumber } from "@/lib/slug";
import { initials } from "@/lib/utils";
import { COLORS } from "@/lib/vehicle-options";
import { getPublicSettings } from "@/modules/settings/queries";
import {
  getSellerVehicles,
  getSimilarVehicles,
  getVehicleByNumber,
  type VehicleDetail,
} from "@/modules/vehicles/queries";

async function loadVehicle(slug: string) {
  const number = parseVehicleNumber(slug);
  if (!number) return null;
  return getVehicleByNumber(number);
}

export async function generateMetadata({ params }: PageProps<"/[locale]/avtomobillar/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const vehicle = await loadVehicle(slug);
  if (!vehicle) return { robots: { index: false } };
  const [t, tv] = await Promise.all([
    getTranslations({ locale: locale as AppLocale, namespace: "seo" }),
    getTranslations({ locale: locale as AppLocale, namespace: "vehicle" }),
  ]);
  const title = `${vehicle.brandName} ${vehicle.modelName} ${vehicle.year}`;
  const price = formatPrice(vehicle.price, vehicle.currency, locale);
  const description = t("vehicleDescription", {
    title,
    mileage: formatMileage(vehicle.mileageKm, locale),
    fuel: vehicle.fuelType ? tv(`fuelTypes.${vehicle.fuelType}`) : "",
    transmission: vehicle.transmission ? tv(`transmissions.${vehicle.transmission}`) : "",
    region: vehicle.city ?? vehicle.regionName?.[locale as AppLocale] ?? "",
    number: vehicle.number,
  });
  const image = vehicle.images[0];
  return {
    title: t("vehicleTitle", { title, price }),
    description,
    alternates: alternatesFor(`/avtomobillar/${vehicle.slug}`, locale),
    robots: vehicle.status === "sold" ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "article",
      title: `${title} — ${price}`,
      description,
      url: localizedUrl(`/avtomobillar/${vehicle.slug}`, locale),
      images: image ? [{ url: image.urlLg, width: image.width, height: image.height, alt: title }] : undefined,
    },
  };
}

function SpecRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-dashed border-border py-3 last:border-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

function VehicleJsonLd({ vehicle, locale }: { vehicle: VehicleDetail; locale: string }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Car",
    name: `${vehicle.brandName} ${vehicle.modelName} ${vehicle.year}`,
    brand: { "@type": "Brand", name: vehicle.brandName },
    model: vehicle.modelName,
    vehicleModelDate: String(vehicle.year),
    mileageFromOdometer: { "@type": "QuantitativeValue", value: vehicle.mileageKm, unitCode: "KMT" },
    fuelType: vehicle.fuelType ?? undefined,
    vehicleTransmission: vehicle.transmission ?? undefined,
    bodyType: vehicle.bodyType,
    color: vehicle.color ?? undefined,
    itemCondition: vehicle.condition === "new" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
    image: vehicle.images.map((i) => i.urlLg),
    description: vehicle.description ?? undefined,
    url: localizedUrl(`/avtomobillar/${vehicle.slug}`, locale),
    offers: {
      "@type": "Offer",
      price: vehicle.price,
      priceCurrency: vehicle.currency,
      availability: vehicle.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      seller: vehicle.dealership
        ? { "@type": "AutoDealer", name: vehicle.dealership.name }
        : { "@type": "Person", name: vehicle.seller.name ?? "AutoSavdo" },
    },
  };
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output with "<" escaped cannot break out of the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

async function RelatedSections({ vehicle }: { vehicle: VehicleDetail }) {
  const [t, locale, settings, similar, sellerOther] = await Promise.all([
    getTranslations("vehicle"),
    getLocale(),
    getPublicSettings(),
    getSimilarVehicles(vehicle),
    getSellerVehicles(vehicle.ownerId, vehicle.id),
  ]);
  return (
    <>
      {sellerOther.length > 0 ? (
        <section className="mt-16">
          <h2 className="section-title mb-6">{t("sellerOther")}</h2>
          <VehicleGrid>
            {sellerOther.map((v) => (
              <VehicleCard key={v.id} vehicle={v} rate={settings.usdUzsRate} locale={locale} />
            ))}
          </VehicleGrid>
        </section>
      ) : null}
      {similar.length > 0 ? (
        <section className="mt-16">
          <h2 className="section-title mb-6">{t("similar")}</h2>
          <VehicleGrid>
            {similar.map((v) => (
              <VehicleCard key={v.id} vehicle={v} rate={settings.usdUzsRate} locale={locale} />
            ))}
          </VehicleGrid>
        </section>
      ) : null}
    </>
  );
}

async function VehicleDetailView({ vehicle }: { vehicle: VehicleDetail }) {
  const [t, tNav, tf, locale, settings] = await Promise.all([
    getTranslations("vehicle"),
    getTranslations("nav"),
    getTranslations("filters"),
    getLocale(),
    getPublicSettings(),
  ]);
  const title = `${vehicle.brandName} ${vehicle.modelName}`;
  const fullTitle = `${title} ${vehicle.year}`;
  const regionLabel = vehicle.regionName?.[locale as AppLocale] ?? "";
  const colorHex = COLORS.find((c) => c.code === vehicle.color)?.hex;
  const sold = vehicle.status === "sold";

  const keySpecs = [
    { icon: Calendar, label: t("year"), value: String(vehicle.year) },
    { icon: Gauge, label: t("mileage"), value: formatMileage(vehicle.mileageKm, locale) },
    {
      icon: Fuel,
      label: t("fuel"),
      value: vehicle.fuelType ? t(`fuelTypes.${vehicle.fuelType}`) : "—",
    },
    {
      icon: Settings2,
      label: t("transmission"),
      value: vehicle.transmission ? t(`transmissions.${vehicle.transmission}`) : "—",
    },
  ];

  return (
    <div className="container-page py-6 sm:py-8">
      <VehicleJsonLd vehicle={vehicle} locale={locale} />
      <ViewTracker vehicle={{ id: vehicle.id, slug: vehicle.slug, title: fullTitle, image: vehicle.coverImageUrl }} />

      <Breadcrumb className="mb-5">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">{t("breadcrumbHome")}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/avtomobillar">{tNav("cars")}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={`/avtomobillar/marka/${vehicle.brandSlug}`}>{vehicle.brandName}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="hidden sm:block" />
          <BreadcrumbItem className="hidden sm:inline-flex">
            <BreadcrumbPage>{vehicle.modelName}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {sold ? (
        <div className="mb-5 rounded-2xl bg-ink px-5 py-3 text-center font-heading font-bold text-white">
          {t("soldBanner")}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <Gallery images={vehicle.images} title={fullTitle} />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {keySpecs.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-border/70 bg-card p-4">
                <Icon className="size-5 text-primary" />
                <p className="mt-3 text-xs text-muted-foreground">{label}</p>
                <p className="mt-0.5 font-semibold">{value}</p>
              </div>
            ))}
          </div>

          <section className="rounded-3xl border border-border/70 bg-card p-6">
            <h2 className="font-heading text-xl font-bold">{t("specs")}</h2>
            <dl className="mt-4 grid gap-x-10 md:grid-cols-2">
              <div>
                <SpecRow label={t("brand")} value={vehicle.brandName} />
                <SpecRow label={t("model")} value={vehicle.modelName} />
                {vehicle.trim ? <SpecRow label={t("trim")} value={vehicle.trim} /> : null}
                <SpecRow label={t("year")} value={vehicle.year} />
                <SpecRow label={t("body")} value={t(`bodyTypes.${vehicle.bodyType}`)} />
                <SpecRow
                  label={t("color")}
                  value={
                    vehicle.color ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="size-3.5 rounded-full border border-black/10"
                          style={{ background: colorHex }}
                        />
                        {t(`colors.${vehicle.color as (typeof COLORS)[number]["code"]}`)}
                      </span>
                    ) : (
                      "—"
                    )
                  }
                />
                <SpecRow label={t("condition")} value={t(`conditions.${vehicle.condition}`)} />
              </div>
              <div>
                <SpecRow label={t("mileage")} value={formatMileage(vehicle.mileageKm, locale)} />
                <SpecRow label={t("engine")} value={formatEngine(vehicle.engineVolume, locale) ?? "—"} />
                {vehicle.powerHp ? (
                  <SpecRow label={t("power")} value={t("powerValue", { value: vehicle.powerHp })} />
                ) : null}
                <SpecRow label={t("drive")} value={t(`driveTypes.${vehicle.driveType as "fwd" | "rwd" | "awd"}`)} />
                <SpecRow
                  label={t("paint")}
                  value={t(
                    `paintConditions.${vehicle.paintCondition as "original" | "minor_touchups" | "partially_painted" | "fully_painted"}`,
                  )}
                />
                {vehicle.ownersCount !== null ? <SpecRow label={t("owners")} value={vehicle.ownersCount} /> : null}
                <SpecRow
                  label={t("customs")}
                  value={vehicle.customsCleared ? t("customsCleared") : t("customsNotCleared")}
                />
              </div>
            </dl>
          </section>

          {vehicle.description ? (
            <section className="rounded-3xl border border-border/70 bg-card p-6">
              <h2 className="font-heading text-xl font-bold">{t("description")}</h2>
              <p className="mt-4 leading-relaxed whitespace-pre-line text-foreground/85">{vehicle.description}</p>
            </section>
          ) : null}

          {vehicle.features.length > 0 ? (
            <section className="rounded-3xl border border-border/70 bg-card p-6">
              <h2 className="font-heading text-xl font-bold">{t("features")}</h2>
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {vehicle.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm">
                    <span className="grid size-5 place-items-center rounded-full bg-primary/10 text-primary">
                      <Check className="size-3" />
                    </span>
                    {t(`featureLabels.${f}` as never)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <PromoBadges
                  isFeatured={vehicle.isFeatured}
                  isTop={vehicle.isTop}
                  isUrgent={vehicle.isUrgent}
                  className="mb-3"
                />
                <h1 className="font-heading text-2xl leading-tight font-extrabold tracking-tight">
                  {title} <span className="text-muted-foreground">{vehicle.year}</span>
                </h1>
                {vehicle.trim ? <p className="mt-1 text-sm text-muted-foreground">{vehicle.trim}</p> : null}
              </div>
              <FavoriteButton vehicleId={vehicle.id} variant="outline" />
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
              <Price
                price={vehicle.price}
                currency={vehicle.currency}
                rate={settings.usdUzsRate}
                locale={locale}
                size="lg"
              />
              {vehicle.isNegotiable ? (
                <span className="rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-700">
                  {t("negotiable")}
                </span>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {vehicle.creditAvailable ? (
                <span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                  {t("badges.credit")}
                </span>
              ) : null}
              {vehicle.exchangePossible ? (
                <span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                  {t("badges.exchange")}
                </span>
              ) : null}
            </div>

            <p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4" />
              {[vehicle.city, regionLabel].filter(Boolean).join(", ")}
            </p>

            <div className="mt-5">
              <ContactActions
                vehicleId={vehicle.id}
                ownerId={vehicle.ownerId}
                showPhone={vehicle.showPhone}
                sold={sold}
                vehicleTitle={fullTitle}
              />
            </div>
          </div>

          <div className="rounded-3xl border border-border/70 bg-card p-5">
            {vehicle.dealership ? (
              <Link href={`/dilerlar/${vehicle.dealership.slug}`} className="flex items-center gap-3">
                <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink font-heading font-bold text-white">
                  {vehicle.dealership.logoUrl ? (
                    <Image src={vehicle.dealership.logoUrl} alt="" fill sizes="48px" className="object-cover" />
                  ) : (
                    vehicle.dealership.name.slice(0, 1)
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{vehicle.dealership.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    <BadgeCheck className="size-3.5" />
                    {t("badges.verified")}
                  </span>
                </span>
              </Link>
            ) : (
              <div className="flex items-center gap-3">
                <Avatar className="size-12">
                  {vehicle.seller.avatarUrl ? <AvatarImage src={vehicle.seller.avatarUrl} alt="" /> : null}
                  <AvatarFallback className="bg-muted font-semibold">{initials(vehicle.seller.name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{vehicle.seller.name ?? t("sellerPrivate")}</p>
                  <p className="text-xs text-muted-foreground">{t("sellerPrivate")}</p>
                </div>
              </div>
            )}
            <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              <li>{t("memberSince", { date: formatDate(vehicle.seller.memberSince, locale, { day: undefined }) })}</li>
              <li>{t("activeListings", { count: vehicle.seller.activeListings })}</li>
            </ul>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            {t("safetyNote")}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
            <span>{t("listingNumber", { number: vehicle.number })}</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5" />
              {groupDigits(vehicle.viewsCount)}
            </span>
            {vehicle.publishedAt ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                <TimeAgo date={vehicle.publishedAt} />
              </span>
            ) : null}
          </div>
          <div className="flex items-center justify-between">
            <ShareButton title={fullTitle} />
            <ReportButton targetType="vehicle" targetId={vehicle.id} />
          </div>
          <p className="sr-only">{tf("carsForSale")}</p>
        </aside>
      </div>

      <Suspense
        fallback={
          <div className="mt-16">
            <VehicleGridSkeleton count={4} />
          </div>
        }
      >
        <RelatedSections vehicle={vehicle} />
      </Suspense>
    </div>
  );
}

/**
 * The listing is resolved before anything streams so that removed/unpublished
 * listings return a real HTTP 404 and renamed slugs a 308 redirect. The page has
 * no per-user data (personalisation hydrates client-side), so every URL is
 * rendered once and served from the cache until its `vehicle:<number>` tag changes.
 */
export const instant = false;

export default async function VehiclePage({ params }: PageProps<"/[locale]/avtomobillar/[slug]">) {
  const { slug } = await params;
  const vehicle = await loadVehicle(slug);
  if (!vehicle) notFound();
  if (vehicle.slug !== slug) permanentRedirect(`/avtomobillar/${vehicle.slug}`);
  return <VehicleDetailView vehicle={vehicle} />;
}
