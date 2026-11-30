import { Building2, Check, CreditCard, Flag, ListChecks, ShieldCheck, Users, X } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BarChart } from "@/components/charts/bar-chart";
import { DashboardSkeleton, PageHeader, StatCard } from "@/components/dashboard/page-header";
import { formatDate, formatPrice, groupDigits } from "@/lib/format";
import { getAdminStats } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

async function Overview() {
  await requirePageStaff("/admin");
  const [t, locale, stats] = await Promise.all([getTranslations("admin"), getLocale(), getAdminStats()]);
  return (
    <>
      <PageHeader title={t("nav.overview")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("statsUsers")} value={groupDigits(stats.users.total)} icon={<Users className="size-4" />} />
        <StatCard
          label={t("statsNewUsers")}
          value={groupDigits(stats.users.new7)}
          icon={<Users className="size-4" />}
        />
        <StatCard
          label={t("statsActive")}
          value={groupDigits(stats.listings.active)}
          icon={<ListChecks className="size-4" />}
        />
        <StatCard
          label={t("statsPending")}
          value={groupDigits(stats.listings.pending)}
          icon={<ShieldCheck className="size-4" />}
        />
        <StatCard label={t("statsReports")} value={groupDigits(stats.openReports)} icon={<Flag className="size-4" />} />
        <StatCard
          label={t("statsDealers")}
          value={groupDigits(stats.pendingDealers)}
          icon={<Building2 className="size-4" />}
        />
        <StatCard
          label={t("statsRevenue")}
          value={formatPrice(stats.revenue30, "UZS", locale)}
          icon={<CreditCard className="size-4" />}
        />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <section className="rounded-2xl border border-border/70 bg-card p-6 shadow-card">
          <h2 className="mb-6 font-heading text-lg font-bold">{t("listingsChart")}</h2>
          <BarChart
            label={t("listingsChart")}
            data={stats.series}
            formatLabel={(d) => (d ? formatDate(d, locale, { year: undefined }) : "")}
          />
        </section>
        <section className="rounded-2xl border border-border/70 bg-card p-6 shadow-card">
          <h2 className="mb-4 font-heading text-lg font-bold">{t("integrations")}</h2>
          <ul className="space-y-2.5">
            {Object.entries(stats.integrations).map(([name, ok]) => (
              <li key={name} className="flex items-center justify-between text-sm">
                <span className="font-medium capitalize">{name}</span>
                <span
                  className={
                    ok
                      ? "inline-flex items-center gap-1 text-emerald-600"
                      : "inline-flex items-center gap-1 text-muted-foreground"
                  }
                >
                  {ok ? <Check className="size-4" /> : <X className="size-4" />}
                  {ok ? t("configured") : t("notConfigured")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Overview />
    </Suspense>
  );
}
