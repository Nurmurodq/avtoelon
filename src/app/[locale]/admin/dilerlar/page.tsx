import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DealerControls } from "@/components/admin/admin-controls";
import { AdminCard, FilterTabs } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { DEALERSHIP_STATUSES, type DealershipStatus } from "@/lib/enums";
import { formatDate } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { getAdminDealers } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

const VARIANT = { pending: "warning", verified: "success", rejected: "destructive", suspended: "muted" } as const;
const LABEL_KEY = {
  pending: "statusPending",
  verified: "statusVerified",
  rejected: "statusRejected",
  suspended: "statusSuspended",
} as const;

async function Dealers({ searchParams }: { searchParams: PageProps<"/[locale]/admin/dilerlar">["searchParams"] }) {
  await requirePageStaff("/admin/dilerlar");
  const sp = await searchParams;
  const status = DEALERSHIP_STATUSES.includes(sp.status as DealershipStatus)
    ? (sp.status as DealershipStatus)
    : undefined;
  const [t, td, tc, locale, dealers] = await Promise.all([
    getTranslations("admin"),
    getTranslations("dealers"),
    getTranslations("common"),
    getLocale(),
    getAdminDealers(status),
  ]);
  return (
    <>
      <PageHeader title={t("nav.dealers")} />
      <div className="mb-4">
        <FilterTabs
          active={status ?? "all"}
          items={[
            { value: "all", label: tc("all"), href: "/admin/dilerlar" },
            ...DEALERSHIP_STATUSES.map((s) => ({
              value: s,
              label: td(LABEL_KEY[s]),
              href: `/admin/dilerlar?status=${s}`,
            })),
          ]}
        />
      </div>
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{td("name")}</TableHead>
              <TableHead className="hidden md:table-cell">{td("tin")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("owner")}</TableHead>
              <TableHead>{tc("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {dealers.map((d) => (
              <TableRow key={d.id}>
                <TableCell>
                  {d.status === "verified" ? (
                    <Link href={`/dilerlar/${d.slug}`} className="block font-medium hover:text-primary">
                      {d.name}
                    </Link>
                  ) : (
                    <span className="block font-medium">{d.name}</span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {d.legalName ?? "—"} · {formatUzPhone(d.phone)} · {formatDate(d.createdAt, locale)}
                  </span>
                </TableCell>
                <TableCell className="hidden font-mono text-sm md:table-cell">{d.tin ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={VARIANT[d.status]}>{td(LABEL_KEY[d.status])}</Badge>
                  {d.statusReason ? (
                    <span className="mt-1 block max-w-48 truncate text-xs text-muted-foreground">{d.statusReason}</span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-sm lg:table-cell">
                  {d.ownerName ?? "—"}
                  <span className="block text-xs text-muted-foreground">{formatUzPhone(d.ownerPhone)}</span>
                </TableCell>
                <TableCell>
                  <DealerControls dealershipId={d.id} status={d.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {dealers.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
        ) : null}
      </AdminCard>
    </>
  );
}

export default function AdminDealersPage({ searchParams }: PageProps<"/[locale]/admin/dilerlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dealers searchParams={searchParams} />
    </Suspense>
  );
}
