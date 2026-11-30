import { BadgeCheck, Car, Clock, ExternalLink, Eye, PhoneCall, XCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DealershipForm } from "@/components/dashboard/dealership-form";
import { DashboardSkeleton, PageHeader, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { groupDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getRegions } from "@/modules/catalog/queries";
import { getDealerStats, getOwnDealership } from "@/modules/dealerships/queries";
import { requirePageUser } from "@/server/page-auth";

async function Dealership() {
  const user = await requirePageUser("/kabinet/diler");
  const [t, regions, dealership] = await Promise.all([
    getTranslations("dealers"),
    getRegions(),
    getOwnDealership(user.id),
  ]);
  const stats = dealership?.status === "verified" ? await getDealerStats(dealership.id) : null;

  const status = dealership
    ? {
        pending: {
          icon: Clock,
          title: t("statusPending"),
          text: t("statusPendingText"),
          tone: "bg-amber-50 text-amber-900 border-amber-200",
        },
        verified: {
          icon: BadgeCheck,
          title: t("statusVerified"),
          text: null,
          tone: "bg-emerald-50 text-emerald-900 border-emerald-200",
        },
        rejected: {
          icon: XCircle,
          title: t("statusRejected"),
          text: dealership.statusReason,
          tone: "bg-destructive/5 text-destructive border-destructive/30",
        },
        suspended: {
          icon: XCircle,
          title: t("statusSuspended"),
          text: dealership.statusReason,
          tone: "bg-destructive/5 text-destructive border-destructive/30",
        },
      }[dealership.status]
    : null;

  return (
    <>
      <PageHeader
        title={dealership ? t("dashboardTitle") : t("applyTitle")}
        description={dealership ? dealership.name : t("applySubtitle")}
        actions={
          dealership?.status === "verified" ? (
            <Button asChild variant="outline">
              <Link href={`/dilerlar/${dealership.slug}`}>
                <ExternalLink className="size-4" />
                {t("publicPage")}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {status ? (
        <div className={cn("mb-6 flex gap-3 rounded-2xl border p-4 text-sm", status.tone)}>
          <status.icon className="size-5 shrink-0" />
          <div>
            <p className="font-semibold">{status.title}</p>
            {status.text ? <p className="mt-1 opacity-90">{status.text}</p> : null}
          </div>
        </div>
      ) : null}
      {stats ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard
            label={t("statsInventory")}
            value={groupDigits(stats.inventory)}
            icon={<Car className="size-4" />}
          />
          <StatCard label={t("statsViews")} value={groupDigits(stats.views)} icon={<Eye className="size-4" />} />
          <StatCard label={t("statsLeads")} value={groupDigits(stats.leads)} icon={<PhoneCall className="size-4" />} />
        </div>
      ) : null}
      <DealershipForm
        regions={regions}
        exists={Boolean(dealership)}
        logoUrl={dealership?.logoUrl ?? null}
        coverUrl={dealership?.coverUrl ?? null}
        defaults={
          dealership
            ? {
                name: dealership.name,
                legalName: dealership.legalName ?? "",
                tin: dealership.tin ?? "",
                description: dealership.description ?? "",
                phone: dealership.phone,
                email: dealership.email ?? "",
                website: dealership.website ?? "",
                telegram: dealership.telegram ?? "",
                regionCode: dealership.regionCode,
                city: dealership.city ?? "",
                address: dealership.address ?? "",
                workingHours: dealership.workingHours ?? "",
              }
            : { phone: user.phone ?? "", regionCode: "tashkent-city" }
        }
      />
    </>
  );
}

export default function DealershipPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dealership />
    </Suspense>
  );
}
