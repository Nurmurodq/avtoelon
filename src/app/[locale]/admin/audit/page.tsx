import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AdminCard, AdminSearch } from "@/components/admin/admin-ui";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { PaginationNav } from "@/components/marketplace/pagination-nav";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, groupDigits } from "@/lib/format";
import { getAuditLogs } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

async function Audit({ searchParams }: { searchParams: PageProps<"/[locale]/admin/audit">["searchParams"] }) {
  await requirePageStaff("/admin/audit", "admin");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [t, tc, locale, data] = await Promise.all([
    getTranslations("admin"),
    getTranslations("common"),
    getLocale(),
    getAuditLogs({ q, page }),
  ]);
  return (
    <>
      <PageHeader
        title={t("auditTitle")}
        description={`${tc("total")}: ${groupDigits(data.total)}`}
        actions={<AdminSearch action="" defaultValue={q} placeholder={t("search")} />}
      />
      <AdminCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{tc("date")}</TableHead>
              <TableHead>{t("auditActor")}</TableHead>
              <TableHead>{t("auditAction")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("auditEntity")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("auditIp")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-xs whitespace-nowrap">
                  {formatDate(l.createdAt, locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </TableCell>
                <TableCell className="text-sm">{l.actorName ?? "system"}</TableCell>
                <TableCell>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{l.action}</code>
                  {Object.keys(l.metadata ?? {}).length ? (
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">metadata</summary>
                      <pre className="mt-1 max-w-md overflow-x-auto rounded bg-muted p-2">
                        {JSON.stringify(l.metadata, null, 2)}
                      </pre>
                    </details>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-xs md:table-cell">
                  {l.entityType}
                  {l.entityId ? ` · ${l.entityId}` : ""}
                </TableCell>
                <TableCell className="hidden font-mono text-xs lg:table-cell">{l.ip ?? "—"}</TableCell>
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
        totalPages={Math.max(1, Math.ceil(data.total / 50))}
        basePath="/admin/audit"
        query={q ? { q } : {}}
      />
    </>
  );
}

export default function AuditPage({ searchParams }: PageProps<"/[locale]/admin/audit">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Audit searchParams={searchParams} />
    </Suspense>
  );
}
