import { Heart } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { VehicleCard } from "@/components/vehicles/vehicle-card";
import { Link } from "@/i18n/navigation";
import { getFavoriteVehicles } from "@/modules/favorites/queries";
import { getPublicSettings } from "@/modules/settings/queries";
import { requirePageUser } from "@/server/page-auth";

async function Favorites() {
  const user = await requirePageUser("/kabinet/saralanganlar");
  const [t, tn, locale, settings, vehicles] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("nav"),
    getLocale(),
    getPublicSettings(),
    getFavoriteVehicles(user.id),
  ]);
  return (
    <>
      <PageHeader title={t("favoritesTitle")} />
      {vehicles.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Heart />
            </EmptyMedia>
            <EmptyTitle>{t("emptyFavorites")}</EmptyTitle>
            <EmptyDescription>{t("emptyFavoritesText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/avtomobillar">{tn("cars")}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => (
            <VehicleCard key={v.id} vehicle={v} rate={settings.usdUzsRate} locale={locale} />
          ))}
        </div>
      )}
    </>
  );
}

export default function FavoritesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Favorites />
    </Suspense>
  );
}
