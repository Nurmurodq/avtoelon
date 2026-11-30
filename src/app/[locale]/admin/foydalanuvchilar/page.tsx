import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { UserControls } from "@/components/admin/admin-controls";
import { AdminCard, AdminSearch, FilterTabs } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { PaginationNav } from "@/components/marketplace/pagination-nav";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { USER_ROLES, type UserRole } from "@/lib/enums";
import { formatDate, groupDigits } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { ADMIN_PAGE_SIZE, getAdminUsers } from "@/modules/admin/queries";
import { isAdmin } from "@/server/auth";
import { requirePageStaff } from "@/server/page-auth";

const STATUS_VARIANT = { active: "success", suspended: "warning", banned: "destructive" } as const;

async function Users({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/admin/foydalanuvchilar">["searchParams"];
}) {
  const me = await requirePageStaff("/admin/foydalanuvchilar");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : undefined;
  const role = USER_ROLES.includes(sp.role as UserRole) ? (sp.role as UserRole) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [t, tc, locale, data] = await Promise.all([
    getTranslations("admin"),
    getTranslations("common"),
    getLocale(),
    getAdminUsers({ q, role, page }),
  ]);
  return (
    <>
      <PageHeader
        title={t("nav.users")}
        description={`${tc("total")}: ${groupDigits(data.total)}`}
        actions={<AdminSearch action="" defaultValue={q} placeholder={t("search")} />}
      />
      <div className="mb-4">
        <FilterTabs
          active={role ?? "all"}
          items={[
            { value: "all", label: tc("all"), href: "/admin/foydalanuvchilar" },
            ...USER_ROLES.map((r) => ({ value: r, label: t(`roles.${r}`), href: `/admin/foydalanuvchilar?role=${r}` })),
          ]}
        />
      </div>
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("user")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("listings")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("joined")}</TableHead>
              <TableHead>{tc("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <span className="block font-medium">{u.fullName ?? "—"}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatUzPhone(u.phone) || u.email} · {t(`roles.${u.role}`)}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[u.status]}>{t(`accountStatuses.${u.status}`)}</Badge>
                  {u.statusReason ? (
                    <span className="mt-1 block max-w-48 truncate text-xs text-muted-foreground">{u.statusReason}</span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden md:table-cell">{u.listings}</TableCell>
                <TableCell className="hidden text-sm lg:table-cell">{formatDate(u.createdAt, locale)}</TableCell>
                <TableCell>
                  <UserControls
                    userId={u.id}
                    role={u.role}
                    status={u.status}
                    canManageRoles={isAdmin(me)}
                    isSelf={u.id === me.id}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AdminCard>
      <PaginationNav
        page={page}
        totalPages={Math.max(1, Math.ceil(data.total / ADMIN_PAGE_SIZE))}
        basePath="/admin/foydalanuvchilar"
        query={{ ...(q ? { q } : {}), ...(role ? { role } : {}) }}
      />
    </>
  );
}

export default function AdminUsersPage({ searchParams }: PageProps<"/[locale]/admin/foydalanuvchilar">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}
