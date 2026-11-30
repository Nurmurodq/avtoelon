import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AdminCard, FilterTabs } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { PaginationNav } from "@/components/marketplace/pagination-nav";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAYMENT_STATUSES, type PaymentStatus } from "@/lib/enums";
import { formatDate, formatPrice, groupDigits } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { ADMIN_PAGE_SIZE, getAdminPayments } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

const VARIANT = {
  paid: "success",
  pending: "warning",
  processing: "info",
  cancelled: "muted",
  failed: "destructive",
  refunded: "secondary",
} as const;

async function Payments({ searchParams }: { searchParams: PageProps<"/[locale]/admin/tolovlar">["searchParams"] }) {
  await requirePageStaff("/admin/tolovlar", "admin");
  const sp = await searchParams;
  const status = PAYMENT_STATUSES.includes(sp.status as PaymentStatus) ? (sp.status as PaymentStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [t, td, tc, locale, data] = await Promise.all([
    getTranslations("admin"),
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
    getAdminPayments({ status, page }),
  ]);
  return (
    <>
      <PageHeader title={t("paymentsTitle")} description={`${tc("total")}: ${groupDigits(data.total)}`} />
      <div className="mb-4">
        <FilterTabs
          active={status ?? "all"}
          items={[
            { value: "all", label: tc("all"), href: "/admin/tolovlar" },
            ...PAYMENT_STATUSES.map((s) => ({
              value: s,
              label: td(`paymentStatus.${s}`),
              href: `/admin/tolovlar?status=${s}`,
            })),
          ]}
        />
      </div>
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>№</TableHead>
              <TableHead>{t("user")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead className="hidden lg:table-cell">{tc("date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">
                  {p.number}
                  <span className="block font-sans text-muted-foreground capitalize">{p.provider}</span>
                </TableCell>
                <TableCell className="text-sm">
                  {p.userName ?? "—"}
                  <span className="block text-xs text-muted-foreground">{formatUzPhone(p.userPhone)}</span>
                </TableCell>
                <TableCell className="font-semibold">{formatPrice(p.amountUzs, "UZS", locale)}</TableCell>
                <TableCell>
                  <Badge variant={VARIANT[p.status]}>{td(`paymentStatus.${p.status}`)}</Badge>
                </TableCell>
                <TableCell className="hidden text-sm lg:table-cell">
                  {formatDate(p.createdAt, locale, { hour: "2-digit", minute: "2-digit" })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
        ) : null}
      </AdminCard>
      <PaginationNav
        page={page}
        totalPages={Math.max(1, Math.ceil(data.total / ADMIN_PAGE_SIZE))}
        basePath="/admin/tolovlar"
        query={status ? { status } : {}}
      />
    </>
  );
}

export default function AdminPaymentsPage({ searchParams }: PageProps<"/[locale]/admin/tolovlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Payments searchParams={searchParams} />
    </Suspense>
  );
}
