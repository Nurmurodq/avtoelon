import { AlertTriangle, Eye, Heart, ListChecks, MessageCircle, Phone, Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BarChart } from "@/components/charts/bar-chart";
import { DashboardSkeleton, PageHeader, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatDate, groupDigits } from "@/lib/format";
import { getOwnerOverview } from "@/modules/vehicles/owner-queries";
import { requirePageUser } from "@/server/page-auth";

async function Overview() {
  const user = await requirePageUser("/kabinet");
  const [t, locale, overview] = await Promise.all([
    getTranslations("dashboard"),
    getLocale(),
    getOwnerOverview(user.id),
  ]);
  return (
    <>
      <PageHeader
        title={t("welcome", { name: user.fullName?.split(" ")[0] ?? "" })}
        description={t("overview")}
        actions={
          <Button asChild>
            <Link href="/sotish">
              <Plus className="size-4" />
              {t("newListing")}
            </Link>
          </Button>
        }
      />
      {user.status !== "active" ? (
        <div className="mb-6 flex gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">{t("suspendedTitle")}</p>
            <p className="mt-1">{t("suspendedText")}</p>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("statsActive")} value={overview.counts.active} icon={<ListChecks className="size-4" />} />
        <StatCard
          label={t("statsViews")}
          value={groupDigits(overview.totals.views)}
          icon={<Eye className="size-4" />}
        />
        <StatCard
          label={t("statsPhone")}
          value={groupDigits(overview.totals.phoneReveals)}
          icon={<Phone className="size-4" />}
        />
        <StatCard
          label={t("statsFavorites")}
          value={groupDigits(overview.totals.favorites)}
          icon={<Heart className="size-4" />}
        />
        <StatCard
          label={t("statsMessages")}
          value={groupDigits(overview.totals.conversations)}
          icon={<MessageCircle className="size-4" />}
        />
      </div>
      <section className="mt-6 rounded-2xl border border-border/70 bg-card p-6 shadow-card">
        <h2 className="font-heading text-lg font-bold">{t("viewsChart")}</h2>
        <div className="mt-6">
          {overview.series.some((p) => p.views > 0) ? (
            <BarChart
              label={t("viewsChart")}
              data={overview.series.map((p) => ({ label: p.day, value: p.views }))}
              formatLabel={(d) => (d ? formatDate(d, locale, { year: undefined }) : "")}
            />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">{t("noData")}</p>
          )}
        </div>
      </section>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Overview />
    </Suspense>
  );
}
