"use client";

import {
  BarChart3,
  Building2,
  CreditCard,
  Flag,
  ListChecks,
  ScrollText,
  Settings,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function AdminNav({ isAdmin, pending, reports }: { isAdmin: boolean; pending: number; reports: number }) {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  const items = [
    { href: "/admin", label: t("overview"), icon: BarChart3, exact: true },
    { href: "/admin/moderatsiya", label: t("moderation"), icon: ShieldCheck, badge: pending },
    { href: "/admin/elonlar", label: t("listings"), icon: ListChecks },
    { href: "/admin/foydalanuvchilar", label: t("users"), icon: Users },
    { href: "/admin/dilerlar", label: t("dealers"), icon: Building2 },
    { href: "/admin/shikoyatlar", label: t("reports"), icon: Flag, badge: reports },
    ...(isAdmin
      ? [
          { href: "/admin/tariflar", label: t("plans"), icon: Tags },
          { href: "/admin/tolovlar", label: t("payments"), icon: CreditCard },
          { href: "/admin/audit", label: t("audit"), icon: ScrollText },
          { href: "/admin/sozlamalar", label: t("settings"), icon: Settings },
        ]
      : []),
  ];
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
      {items.map(({ href, label, icon: Icon, badge, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-white text-ink" : "text-white/70 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className="size-4" />
            <span className="whitespace-nowrap">{label}</span>
            {badge ? (
              <span className="ml-auto rounded-full bg-primary px-1.5 text-[11px] font-bold text-white">{badge}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
