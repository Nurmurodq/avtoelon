"use client";

import { Bell, CheckCheck, CreditCard, MessageCircle, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TimeAgo } from "@/components/vehicles/time-ago";
import { useInvalidateSession, useSession } from "@/hooks/use-session";
import { Link, useRouter } from "@/i18n/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { deleteNotificationAction, markNotificationsReadAction } from "@/modules/notifications/actions";
import type { NotificationItem } from "@/modules/notifications/queries";

const ICONS: Record<string, typeof Bell> = {
  listing_approved: ShieldCheck,
  listing_rejected: ShieldAlert,
  new_message: MessageCircle,
  payment_succeeded: CreditCard,
  dealership_verified: ShieldCheck,
};

export function NotificationList({ initial }: { initial: NotificationItem[] }) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const [items, setItems] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }
  const [pending, startTransition] = useTransition();
  const invalidate = useInvalidateSession();
  const router = useRouter();
  const { user } = useSession();

  // Live updates: new notifications appear instantly.
  useEffect(() => {
    if (!user?.id) return;
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`notifications-page:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => router.refresh(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, router]);

  function markAll() {
    startTransition(async () => {
      await markNotificationsReadAction({});
      setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      await invalidate();
    });
  }

  function open(item: NotificationItem) {
    if (!item.readAt) {
      void markNotificationsReadAction({ ids: [item.id] }).then(() => invalidate());
      setItems((list) => list.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
    }
  }

  function remove(id: string) {
    setItems((list) => list.filter((n) => n.id !== id));
    void deleteNotificationAction({ id }).then(() => invalidate());
  }

  if (items.length === 0) {
    return (
      <Empty className="rounded-2xl border border-dashed bg-card py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Bell />
          </EmptyMedia>
          <EmptyTitle>{t("emptyNotifications")}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={markAll} disabled={pending || items.every((n) => n.readAt)}>
          <CheckCheck className="size-4" />
          {t("markAllRead")}
        </Button>
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
        {items.map((n) => {
          const Icon = ICONS[n.type] ?? Bell;
          const content = (
            <>
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl",
                  n.readAt ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", n.readAt ? "font-medium" : "font-bold")}>{n.title}</span>
                {n.body ? <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span> : null}
                <TimeAgo date={n.createdAt} className="mt-1 block text-xs text-muted-foreground" />
              </span>
            </>
          );
          return (
            <li key={n.id} className={cn("group flex items-start gap-3 p-4", !n.readAt && "bg-primary/[0.03]")}>
              {n.link ? (
                <Link href={n.link} onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3">
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => open(n)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  {content}
                </button>
              )}
              {!n.readAt ? <span className="mt-2 size-2 rounded-full bg-primary" aria-hidden /> : null}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(n.id)}
                aria-label={tc("delete")}
                className="opacity-60 group-hover:opacity-100"
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
