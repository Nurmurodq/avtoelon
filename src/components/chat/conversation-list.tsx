import { MessageCircle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TimeAgo } from "@/components/vehicles/time-ago";
import { Link } from "@/i18n/navigation";
import { cn, initials } from "@/lib/utils";
import type { ConversationSummary } from "@/modules/messaging/queries";

export async function ConversationList({
  conversations,
  activeId,
  userId,
}: {
  conversations: ConversationSummary[];
  activeId?: string;
  userId: string;
}) {
  const t = await getTranslations("chat");
  await getLocale();
  if (conversations.length === 0) {
    return (
      <Empty className="py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageCircle />
          </EmptyMedia>
          <EmptyTitle>{t("empty")}</EmptyTitle>
          <EmptyDescription>{t("emptyText")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <ul className="divide-y">
      {conversations.map((c) => (
        <li key={c.id}>
          <Link
            href={`/kabinet/xabarlar/${c.id}`}
            aria-current={c.id === activeId ? "page" : undefined}
            className={cn("flex gap-3 p-4 transition-colors hover:bg-muted/60", c.id === activeId && "bg-primary/5")}
          >
            <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
              {c.vehicle?.cover ? (
                <Image src={c.vehicle.cover} alt="" fill sizes="56px" className="object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-sm font-semibold text-muted-foreground">
                  {initials(c.other.name)}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className={cn("truncate text-sm", c.unread ? "font-bold" : "font-semibold")}>
                  {c.other.name ?? "AutoSavdo"}
                </span>
                {c.lastMessageAt ? (
                  <TimeAgo date={c.lastMessageAt} className="shrink-0 text-[11px] text-muted-foreground" />
                ) : null}
              </span>
              <span className="block truncate text-xs text-primary">{c.vehicle?.title ?? t("listingRemoved")}</span>
              <span className="mt-0.5 flex items-center justify-between gap-2">
                <span className={cn("truncate text-sm", c.unread ? "text-foreground" : "text-muted-foreground")}>
                  {c.lastSenderId === userId ? `${t("you")}: ` : ""}
                  {c.lastMessagePreview}
                </span>
                {c.unread ? (
                  <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-white">
                    {c.unread}
                  </span>
                ) : null}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
