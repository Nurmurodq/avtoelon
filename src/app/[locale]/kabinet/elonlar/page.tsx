import { AlertTriangle, Eye, Heart, ListChecks, Phone, Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";

import { ListingActions } from "@/components/dashboard/listing-actions";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PromoBadges } from "@/components/vehicles/promo-badges";
import { Link } from "@/i18n/navigation";
import { formatDate, formatMileage, formatPrice, groupDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getMyVehicles, type OwnerVehicle } from "@/modules/vehicles/owner-queries";
import { requirePageUser } from "@/server/page-auth";

const TABS = ["all", "active", "pending", "draft", "inactive"] as const;
type Tab = (typeof TABS)[number];

function matches(tab: Tab, v: OwnerVehicle) {
  switch (tab) {
    case "active":
      return v.status === "active";
    case "pending":
      return v.status === "pending" || v.status === "rejected";
    case "draft":
      return v.status === "draft";
    case "inactive":
      return ["paused", "sold", "expired"].includes(v.status);
    default:
      return true;
  }
}

async function Listings({ searchParams }: { searchParams: PageProps<"/[locale]/kabinet/elonlar">["searchParams"] }) {
  const user = await requirePageUser("/kabinet/elonlar");
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "all";
  const [t, locale, vehicles] = await Promise.all([getTranslations("dashboard"), getLocale(), getMyVehicles(user.id)]);
  const filtered = vehicles.filter((v) => matches(tab, v));

  return (
    <>
      <PageHeader
        title={t("myListings")}
        actions={
          <Button asChild>
            <Link href="/sotish">
              <Plus className="size-4" />
              {t("newListing")}
            </Link>
          </Button>
        }
      />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-card p-1 shadow-card">
        {TABS.map((key) => {
          const count = vehicles.filter((v) => matches(key, v)).length;
          return (
            <Link
              key={key}
              href={key === "all" ? "/kabinet/elonlar" : `/kabinet/elonlar?tab=${key}`}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium",
                tab === key ? "bg-ink text-white" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`tabs.${key}`)}
              <span className={cn("text-xs", tab === key ? "text-white/70" : "text-muted-foreground")}>{count}</span>
            </Link>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListChecks />
            </EmptyMedia>
            <EmptyTitle>{t("emptyListings")}</EmptyTitle>
            <EmptyDescription>{t("emptyListingsText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/sotish">{t("newListing")}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="space-y-3">
          {filtered.map((v) => (
            <li key={v.id} className="rounded-2xl border border-border/70 bg-card p-4 shadow-card">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl bg-muted sm:w-44">
                  {v.coverImageUrl ? (
                    <Image src={v.coverImageUrl} alt="" fill sizes="176px" className="object-cover" />
                  ) : null}
                  <PromoBadges
                    isFeatured={v.isFeatured}
                    isTop={v.isTop}
                    isUrgent={v.isUrgent}
                    className="absolute top-2 left-2"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={v.status} />
                        <span className="text-xs text-muted-foreground">№ {v.number}</span>
                      </div>
                      <h2 className="mt-1.5 truncate font-heading text-lg font-bold">
                        {v.brandName} {v.modelName} <span className="text-muted-foreground">{v.year}</span>
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {v.price ? formatPrice(v.price, v.currency, locale) : "—"} ·{" "}
                        {formatMileage(v.mileageKm, locale)}
                      </p>
                    </div>
                    <ListingActions id={v.id} slug={v.slug} status={v.status} />
                  </div>
                  {v.status === "rejected" && v.rejectionReason ? (
                    <p className="flex gap-2 rounded-lg bg-destructive/5 p-2.5 text-xs text-destructive">
                      <AlertTriangle className="size-4 shrink-0" />
                      {v.rejectionReason}
                    </p>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="size-3.5" />
                      {groupDigits(v.viewsCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" />
                      {groupDigits(v.phoneRevealsCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="size-3.5" />
                      {groupDigits(v.favoritesCount)}
                    </span>
                    {v.status === "active" && v.expiresAt ? (
                      <span>{t("expiresAt", { date: formatDate(v.expiresAt, locale) })}</span>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function MyListingsPage({ searchParams }: PageProps<"/[locale]/kabinet/elonlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Listings searchParams={searchParams} />
    </Suspense>
  );
}
