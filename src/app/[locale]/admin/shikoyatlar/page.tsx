import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { ReportControls } from "@/components/admin/admin-controls";
import { AdminCard, FilterTabs } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TimeAgo } from "@/components/vehicles/time-ago";
import { Link } from "@/i18n/navigation";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/enums";
import { getAdminReports } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

async function Reports({ searchParams }: { searchParams: PageProps<"/[locale]/admin/shikoyatlar">["searchParams"] }) {
  await requirePageStaff("/admin/shikoyatlar");
  const sp = await searchParams;
  const status = REPORT_STATUSES.includes(sp.status as ReportStatus) ? (sp.status as ReportStatus) : undefined;
  const [t, tr, tc, reports] = await Promise.all([
    getTranslations("admin"),
    getTranslations("report"),
    getTranslations("common"),
    getAdminReports(status),
  ]);
  return (
    <>
      <PageHeader title={t("nav.reports")} />
      <div className="mb-4">
        <FilterTabs
          active={status ?? "open"}
          items={REPORT_STATUSES.map((s) => ({
            value: s,
            label: t(`reportStatuses.${s}`),
            href: s === "open" ? "/admin/shikoyatlar" : `/admin/shikoyatlar?status=${s}`,
          }))}
        />
      </div>
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("reportTarget")}</TableHead>
              <TableHead>{tr("reason")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("reporter")}</TableHead>
              <TableHead>{tc("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-64">
                  <Badge variant="outline" className="mb-1">
                    {r.targetType}
                  </Badge>
                  {r.targetType === "vehicle" && r.vehicleSlug ? (
                    <Link
                      href={`/avtomobillar/${r.vehicleSlug}`}
                      className="block truncate font-medium hover:text-primary"
                    >
                      {r.brandName} {r.modelName} {r.vehicleYear} · № {r.vehicleNumber}
                    </Link>
                  ) : r.targetType === "dealership" && r.targetDealerSlug ? (
                    <Link
                      href={`/dilerlar/${r.targetDealerSlug}`}
                      className="block truncate font-medium hover:text-primary"
                    >
                      {r.targetDealerName}
                    </Link>
                  ) : (
                    <span className="block truncate font-medium">{r.targetUserName ?? r.targetId.slice(0, 8)}</span>
                  )}
                </TableCell>
                <TableCell className="max-w-72">
                  <span className="block font-medium">{tr(`reasons.${r.reason}`)}</span>
                  {r.details ? <span className="line-clamp-2 text-xs text-muted-foreground">{r.details}</span> : null}
                  {r.resolutionNote ? (
                    <span className="mt-1 block text-xs text-primary">↳ {r.resolutionNote}</span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-sm md:table-cell">
                  {r.reporterName ?? "—"}
                  <TimeAgo date={r.createdAt} className="block text-xs text-muted-foreground" />
                </TableCell>
                <TableCell>
                  {r.status === "open" || r.status === "in_review" ? (
                    <ReportControls reportId={r.id} />
                  ) : (
                    <Badge variant="muted">{t(`reportStatuses.${r.status}`)}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {reports.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
        ) : null}
      </AdminCard>
    </>
  );
}

export default function AdminReportsPage({ searchParams }: PageProps<"/[locale]/admin/shikoyatlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}
