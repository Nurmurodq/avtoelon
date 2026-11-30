import { CreditCard } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatPrice } from "@/lib/format";
import { getMyPayments } from "@/modules/payments/queries";
import { requirePageUser } from "@/server/page-auth";

const VARIANT = {
  paid: "success",
  pending: "warning",
  processing: "info",
  cancelled: "muted",
  failed: "destructive",
  refunded: "secondary",
} as const;

async function Payments({ searchParams }: { searchParams: PageProps<"/[locale]/kabinet/tolovlar">["searchParams"] }) {
  const user = await requirePageUser("/kabinet/tolovlar");
  const [t, tc, locale, payments, sp] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
    getMyPayments(user.id),
    searchParams,
  ]);
  const returned = typeof sp.payment === "string" ? payments.find((p) => p.id === sp.payment) : undefined;
  return (
    <>
      <PageHeader title={t("paymentsTitle")} />
      {returned ? (
        <div className="mb-5 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm font-medium">
          {t("paymentReturned", { status: t(`paymentStatus.${returned.status}`) })}
        </div>
      ) : null}
      {payments.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CreditCard />
            </EmptyMedia>
            <EmptyTitle>{t("emptyPayments")}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>№</TableHead>
                <TableHead>{tc("date")}</TableHead>
                <TableHead className="hidden md:table-cell">{tc("total")}</TableHead>
                <TableHead>{tc("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">
                    {p.number}
                    <span className="block font-sans text-muted-foreground capitalize">{p.provider}</span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {formatDate(p.createdAt, locale)}
                    <span className="block max-w-56 truncate text-xs text-muted-foreground">{p.description}</span>
                  </TableCell>
                  <TableCell className="hidden font-semibold md:table-cell">
                    {formatPrice(p.amountUzs, "UZS", locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={VARIANT[p.status]}>{t(`paymentStatus.${p.status}`)}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

export default function PaymentsPage({ searchParams }: PageProps<"/[locale]/kabinet/tolovlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Payments searchParams={searchParams} />
    </Suspense>
  );
}
