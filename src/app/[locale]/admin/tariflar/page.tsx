import { Pencil, Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PlanEditor } from "@/components/admin/admin-forms";
import { AdminCard } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AppLocale } from "@/i18n/routing";
import { formatPrice } from "@/lib/format";
import { getAllPlansForAdmin } from "@/modules/payments/queries";
import { requirePageStaff } from "@/server/page-auth";

async function Plans() {
  await requirePageStaff("/admin/tariflar", "admin");
  const [t, tc, locale, plans] = await Promise.all([
    getTranslations("admin"),
    getTranslations("common"),
    getLocale(),
    getAllPlansForAdmin(),
  ]);
  return (
    <>
      <PageHeader
        title={t("plansTitle")}
        actions={
          <PlanEditor
            trigger={
              <Button>
                <Plus className="size-4" />
                {t("addPlan")}
              </Button>
            }
          />
        }
      />
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("planName")}</TableHead>
              <TableHead>{t("planType")}</TableHead>
              <TableHead>{t("planDuration")}</TableHead>
              <TableHead>{t("planPrice")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <span className="block font-medium">{p.name[locale as AppLocale]}</span>
                  <code className="text-xs text-muted-foreground">{p.code}</code>
                </TableCell>
                <TableCell className="text-sm">{t(`promoTypes.${p.type}`)}</TableCell>
                <TableCell>{p.durationDays}</TableCell>
                <TableCell className="font-semibold">{formatPrice(p.priceUzs, "UZS", locale)}</TableCell>
                <TableCell>
                  <Badge variant={p.isActive ? "success" : "muted"}>{p.isActive ? t("planActive") : "—"}</Badge>
                </TableCell>
                <TableCell>
                  <PlanEditor
                    plan={{
                      id: p.id,
                      code: p.code,
                      type: p.type,
                      name: p.name,
                      description: p.description,
                      durationDays: p.durationDays,
                      priceUzs: p.priceUzs,
                      isActive: p.isActive,
                      sortOrder: p.sortOrder,
                    }}
                    trigger={
                      <Button size="icon-sm" variant="ghost" aria-label={tc("edit")}>
                        <Pencil className="size-4" />
                      </Button>
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AdminCard>
    </>
  );
}

export default function PlansPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Plans />
    </Suspense>
  );
}
