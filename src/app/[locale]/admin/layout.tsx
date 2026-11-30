import { count, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminNav } from "@/components/admin/admin-nav";
import { db } from "@/db";
import { reports, vehicles } from "@/db/schema";
import { isAdmin } from "@/server/auth";
import { requirePageStaff } from "@/server/page-auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The admin area is a blocking route: the staff check runs before anything is
 * streamed, so non-staff users receive a genuine HTTP 404 (no static shell leaks).
 */
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const user = await requirePageStaff("/admin");
  const [t, [pending], [openReports]] = await Promise.all([
    getTranslations("admin"),
    db.select({ value: count() }).from(vehicles).where(eq(vehicles.status, "pending")),
    db
      .select({ value: count() })
      .from(reports)
      .where(inArray(reports.status, ["open", "in_review"])),
  ]);
  return (
    <div className="flex-1 bg-muted/40">
      <div className="mx-auto grid w-full max-w-[1400px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:px-8 lg:py-8">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-ink p-3 text-white">
            <p className="hidden px-3 pt-2 pb-4 text-xs font-semibold tracking-wider text-white/50 uppercase lg:block">
              {t("title")}
            </p>
            <AdminNav isAdmin={isAdmin(user)} pending={pending?.value ?? 0} reports={openReports?.value ?? 0} />
          </div>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
