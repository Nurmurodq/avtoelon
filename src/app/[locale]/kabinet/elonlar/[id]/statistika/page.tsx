import { ArrowLeft, Eye, Heart, MessageCircle, Phone } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BarChart } from "@/components/charts/bar-chart";
import { DashboardSkeleton, PageHeader, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatDate, groupDigits } from "@/lib/format";
import { getVehicleSeries, ownsVehicle } from "@/modules/vehicles/owner-queries";
import { requirePageUser } from "@/server/page-auth";

async function Stats({ params }: { params: PageProps<"/[locale]/kabinet/elonlar/[id]/statistika">["params"] }) {
  const { id } = await params;
  const user = await requirePageUser(`/kabinet/elonlar/${id}/statistika`);
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await ownsVehicle(user.id, id))) notFound();
  const [t, tc, locale, series] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
    getVehicleSeries(user.id, id, 30),
  ]);
  const sum = (k: "views" | "phoneReveals" | "favorites" | "messages") => series.reduce((a, p) => a + p[k], 0);
  return (
    <>
      <PageHeader
        title={t("statsTitle")}
        actions={
          <Button asChild variant="ghost">
            <Link href="/kabinet/elonlar">
              <ArrowLeft className="size-4" />
              {tc("back")}
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("statsViews")} value={groupDigits(sum("views"))} icon={<Eye className="size-4" />} />
        <StatCard
          label={t("statsPhone")}
          value={groupDigits(sum("phoneReveals"))}
          icon={<Phone className="size-4" />}
        />
        <StatCard
          label={t("statsFavorites")}
          value={groupDigits(sum("favorites"))}
          icon={<Heart className="size-4" />}
        />
        <StatCard
          label={t("statsMessages")}
          value={groupDigits(sum("messages"))}
          icon={<MessageCircle className="size-4" />}
        />
      </div>
      <section className="mt-6 rounded-2xl border border-border/70 bg-card p-6 shadow-card">
        <h2 className="mb-6 font-heading text-lg font-bold">{t("statsViews")}</h2>
        <BarChart
          label={t("statsViews")}
          data={series.map((p) => ({ label: p.day, value: p.views }))}
          formatLabel={(d) => (d ? formatDate(d, locale, { year: undefined }) : "")}
        />
      </section>
    </>
  );
}

export default function ListingStatsPage({ params }: PageProps<"/[locale]/kabinet/elonlar/[id]/statistika">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Stats params={params} />
    </Suspense>
  );
}
