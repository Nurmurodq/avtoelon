import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";

import { PromotionControls } from "@/components/admin/admin-controls";
import { AdminCard, AdminSearch, FilterTabs } from "@/components/admin/admin-ui";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { PaginationNav } from "@/components/marketplace/pagination-nav";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { VEHICLE_STATUSES, type PromotionType, type VehicleStatus } from "@/lib/enums";
import { formatDate, formatPrice, groupDigits } from "@/lib/format";
import { ADMIN_PAGE_SIZE, getAdminListings } from "@/modules/admin/queries";
import { isAdmin } from "@/server/auth";
import { requirePageStaff } from "@/server/page-auth";

async function Listings({ searchParams }: { searchParams: PageProps<"/[locale]/admin/elonlar">["searchParams"] }) {
  const user = await requirePageStaff("/admin/elonlar");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : undefined;
  const status = VEHICLE_STATUSES.includes(sp.status as VehicleStatus) ? (sp.status as VehicleStatus) : undefined;
  const promoted = sp.promoted === "1";
  const page = Math.max(1, Number(sp.page) || 1);
  const [t, td, tc, locale, data] = await Promise.all([
    getTranslations("admin"),
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
    getAdminListings({ q, status, promoted, page }),
  ]);
  const query: Record<string, string> = {
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    ...(promoted ? { promoted: "1" } : {}),
  };

  return (
    <>
      <PageHeader
        title={t("nav.listings")}
        description={`${tc("total")}: ${groupDigits(data.total)}`}
        actions={
          <AdminSearch action="" defaultValue={q} placeholder={t("search")} hidden={status ? { status } : undefined} />
        }
      />
      <div className="mb-4">
        <FilterTabs
          active={promoted ? "promoted" : (status ?? "all")}
          items={[
            { value: "all", label: tc("all"), href: "/admin/elonlar" },
            ...(["active", "pending", "paused", "rejected", "sold", "expired"] as const).map((s) => ({
              value: s,
              label: td(`statuses.${s}`),
              href: `/admin/elonlar?status=${s}`,
            })),
            { value: "promoted", label: t("promotedOnly"), href: "/admin/elonlar?promoted=1" },
          ]}
        />
      </div>
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("listings")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("owner")}</TableHead>
              <TableHead className="hidden md:table-cell">{tc("date")}</TableHead>
              {isAdmin(user) ? <TableHead>{t("promoType")}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((v) => {
              const active = (["featured", "top", "urgent"] as PromotionType[]).filter((p) =>
                p === "featured" ? v.featuredActive : p === "top" ? v.topActive : v.urgentActive,
              );
              return (
                <TableRow key={v.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span className="relative h-10 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                        {v.coverImageUrl ? (
                          <Image src={v.coverImageUrl} alt="" fill sizes="56px" className="object-cover" />
                        ) : null}
                      </span>
                      <span className="min-w-0">
                        {v.status === "active" ? (
                          <Link
                            href={`/avtomobillar/${v.slug}`}
                            className="block truncate font-medium hover:text-primary"
                          >
                            {v.brandName} {v.modelName} {v.year}
                          </Link>
                        ) : (
                          <span className="block truncate font-medium">
                            {v.brandName} {v.modelName} {v.year}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          № {v.number} · {v.price ? formatPrice(v.price, v.currency, locale) : "—"} · 👁{" "}
                          {groupDigits(v.viewsCount)}
                        </span>
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={v.status} />
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{v.ownerName ?? "—"}</TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{formatDate(v.createdAt, locale)}</TableCell>
                  {isAdmin(user) ? (
                    <TableCell>
                      {v.status === "active" ? <PromotionControls vehicleId={v.id} active={active} /> : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {data.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
        ) : null}
      </AdminCard>
      <PaginationNav
        page={page}
        totalPages={Math.max(1, Math.ceil(data.total / ADMIN_PAGE_SIZE))}
        basePath="/admin/elonlar"
        query={query}
      />
    </>
  );
}

export default function AdminListingsPage({ searchParams }: PageProps<"/[locale]/admin/elonlar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Listings searchParams={searchParams} />
    </Suspense>
  );
}
