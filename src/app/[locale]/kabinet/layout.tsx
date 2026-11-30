import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardNav } from "@/components/dashboard/dashboard-nav";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function DashboardLayout({ children }: LayoutProps<"/[locale]/kabinet">) {
  return (
    <div className="flex-1 bg-muted/40">
      <div className="container-page grid gap-6 py-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:py-10">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Suspense fallback={<div className="h-10 lg:h-96" />}>
            <DashboardNav />
          </Suspense>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
