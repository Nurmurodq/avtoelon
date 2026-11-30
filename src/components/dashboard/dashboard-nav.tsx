"use client";

import {
  Bell,
  Building2,
  CreditCard,
  Heart,
  LayoutDashboard,
  ListChecks,
  MessageCircle,
  Plus,
  ShieldCheck,
  User,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { useSession } from "@/hooks/use-session";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function DashboardNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { user, unreadMessages, unreadNotifications } = useSession();
  const items = [
    { href: "/kabinet", label: t("dashboard"), icon: LayoutDashboard, exact: true },
    { href: "/kabinet/elonlar", label: t("myListings"), icon: ListChecks },
    { href: "/kabinet/xabarlar", label: t("messages"), icon: MessageCircle, badge: unreadMessages },
    { href: "/kabinet/bildirishnomalar", label: t("notifications"), icon: Bell, badge: unreadNotifications },
    { href: "/kabinet/saralanganlar", label: t("favorites"), icon: Heart },
    { href: "/kabinet/tolovlar", label: t("payments"), icon: CreditCard },
    { href: "/kabinet/diler", label: t("dealership"), icon: Building2 },
    { href: "/kabinet/profil", label: t("profile"), icon: User },
  ];

  return (
    <nav
      aria-label={t("dashboard")}
      className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0"
    >
      <Link
        href="/sotish"
        className="mb-3 hidden items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 lg:flex"
      >
        <Plus className="size-4" />
        {t("sellCar")}
      </Link>
      {items.map(({ href, label, icon: Icon, badge, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-ink text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            <span className="whitespace-nowrap">{label}</span>
            {badge ? (
              <span
                className={cn(
                  "ml-auto rounded-full px-1.5 text-[11px] font-bold",
                  active ? "bg-white text-ink" : "bg-primary text-white",
                )}
              >
                {badge}
              </span>
            ) : null}
          </Link>
        );
      })}
      {user?.isStaff ? (
        <Link
          href="/admin"
          className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-primary hover:bg-primary/5 lg:mt-3 lg:border-t lg:pt-4"
        >
          <ShieldCheck className="size-4" />
          <span className="whitespace-nowrap">{t("admin")}</span>
        </Link>
      ) : null}
    </nav>
  );
}
