import { BadgeCheck, Car, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";

import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { DealerSummary } from "@/modules/dealerships/queries";

export function DealerCard({ dealer, locale }: { dealer: DealerSummary; locale: string }) {
  const t = useTranslations("dealers");
  return (
    <Link
      href={`/dilerlar/${dealer.slug}`}
      className="group flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="relative h-28 bg-gradient-to-br from-ink to-brand-700">
        {dealer.coverUrl ? (
          <Image src={dealer.coverUrl} alt="" fill sizes="400px" className="object-cover opacity-80" />
        ) : null}
      </div>
      <div className="relative -mt-8 flex flex-1 flex-col p-5 pt-0">
        <span className="relative grid size-16 place-items-center overflow-hidden rounded-2xl border-4 border-card bg-ink font-heading text-2xl font-extrabold text-white">
          {dealer.logoUrl ? (
            <Image src={dealer.logoUrl} alt="" fill sizes="64px" className="object-cover" />
          ) : (
            dealer.name.slice(0, 1)
          )}
        </span>
        <h2 className="mt-3 font-heading text-lg font-bold group-hover:text-primary">{dealer.name}</h2>
        <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary">
          <BadgeCheck className="size-3.5" />
          {t("verified")}
        </span>
        {dealer.description ? (
          <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{dealer.description}</p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" />
            {dealer.city ?? dealer.regionName[locale as AppLocale]}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <Car className="size-3.5" />
            {t("inventoryCount", { count: dealer.vehiclesCount })}
          </span>
        </div>
      </div>
    </Link>
  );
}
