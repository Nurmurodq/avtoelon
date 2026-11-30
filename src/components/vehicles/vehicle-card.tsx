import { BadgeCheck, Camera, Fuel, Gauge, MapPin, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";

import { Link } from "@/i18n/navigation";
import { formatEngine, formatMileage } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { VehicleCard as VehicleCardData } from "@/modules/vehicles/read-model";

import { FavoriteButton } from "./favorite-button";
import { Price } from "./price";
import { PromoBadges } from "./promo-badges";
import { TimeAgo } from "./time-ago";

export function VehicleCard({
  vehicle,
  rate,
  locale,
  priority = false,
  layout = "grid",
  regionLabel,
}: {
  vehicle: VehicleCardData;
  rate: number;
  locale: string;
  priority?: boolean;
  layout?: "grid" | "row";
  regionLabel?: string;
}) {
  const t = useTranslations("vehicle");
  const href = `/avtomobillar/${vehicle.slug}`;
  const title = `${vehicle.brandName} ${vehicle.modelName}`;
  const engine = formatEngine(vehicle.engineVolume, locale);

  return (
    <article
      className={cn(
        "group relative flex overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift",
        layout === "grid" ? "flex-col" : "flex-col sm:flex-row",
        vehicle.isFeatured && "ring-1 ring-amber-400/60",
      )}
    >
      <div
        className={cn(
          "relative overflow-hidden bg-muted",
          layout === "grid" ? "aspect-[4/3]" : "aspect-[4/3] sm:w-72 sm:shrink-0",
        )}
      >
        {vehicle.coverImageUrl ? (
          <Image
            src={vehicle.coverImageUrl}
            alt={`${title} ${vehicle.year}`}
            fill
            priority={priority}
            sizes={
              layout === "grid"
                ? "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
                : "(min-width: 640px) 288px, 100vw"
            }
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="grid h-full place-items-center text-sm text-muted-foreground">{t("noPhoto")}</div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
        <PromoBadges
          isFeatured={vehicle.isFeatured}
          isTop={vehicle.isTop}
          isUrgent={vehicle.isUrgent}
          className="absolute top-3 left-3"
        />
        <FavoriteButton vehicleId={vehicle.id} className="absolute top-3 right-3 z-10" />
        {vehicle.imagesCount > 1 ? (
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">
            <Camera className="size-3" />
            {vehicle.imagesCount}
          </span>
        ) : null}
        {vehicle.status === "sold" ? (
          <span className="absolute inset-0 grid place-items-center bg-black/55 font-heading text-lg font-bold text-white uppercase">
            {t("badges.sold")}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-base leading-tight font-bold">
            <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">
              {title}
              <span className="font-semibold text-muted-foreground"> · {vehicle.year}</span>
            </Link>
          </h3>
          {vehicle.trim ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{vehicle.trim}</p> : null}
        </div>

        <Price price={vehicle.price} currency={vehicle.currency} rate={rate} locale={locale} size="md" />

        <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-muted-foreground">
          <li className="inline-flex items-center gap-1">
            <Gauge className="size-3.5" />
            {formatMileage(vehicle.mileageKm, locale)}
          </li>
          {vehicle.fuelType ? (
            <li className="inline-flex items-center gap-1">
              <Fuel className="size-3.5" />
              {t(`fuelTypes.${vehicle.fuelType}`)}
              {engine ? `, ${engine}` : ""}
            </li>
          ) : null}
          {vehicle.transmission ? (
            <li className="inline-flex items-center gap-1">
              <Settings2 className="size-3.5" />
              {t(`transmissions.${vehicle.transmission}`)}
            </li>
          ) : null}
        </ul>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{vehicle.city ?? regionLabel ?? ""}</span>
          </span>
          {vehicle.dealer ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-primary">
              <BadgeCheck className="size-3.5" />
              {t("badges.dealer")}
            </span>
          ) : vehicle.publishedAt ? (
            <TimeAgo date={vehicle.publishedAt} className="shrink-0" />
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function VehicleCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className="skeleton-shimmer aspect-[4/3]" />
      <div className="space-y-3 p-4">
        <div className="skeleton-shimmer h-4 w-3/4 rounded" />
        <div className="skeleton-shimmer h-6 w-1/2 rounded" />
        <div className="skeleton-shimmer h-3 w-full rounded" />
        <div className="skeleton-shimmer h-3 w-2/3 rounded" />
      </div>
    </div>
  );
}

export function VehicleGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>{children}</div>;
}

export function VehicleGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <VehicleGrid>
      {Array.from({ length: count }, (_, i) => (
        <VehicleCardSkeleton key={i} />
      ))}
    </VehicleGrid>
  );
}
