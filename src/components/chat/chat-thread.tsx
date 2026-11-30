"use client";

import { ArrowLeft, Loader2, Send, ShieldAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ReportButton } from "@/components/vehicles/listing-tools";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useInvalidateSession } from "@/hooks/use-session";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn, initials } from "@/lib/utils";
import { fetchNewMessagesAction, markConversationReadAction, sendMessageAction } from "@/modules/messaging/actions";
import type { ChatMessage, ConversationSummary } from "@/modules/messaging/queries";

type UiMessage = ChatMessage & { pending?: boolean };

function dayKey(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Tashkent" });
}

export function ChatThread({
  conversation,
  userId,
  initialMessages,
}: {
  conversation: ConversationSummary;
  userId: string;
  initialMessages: ChatMessage[];
}) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const invalidateSession = useInvalidateSession();
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [sending, startSending] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [now] = useState(() => Date.now());

  // Mark as read on open and whenever new incoming messages arrive.
  const lastIncoming = [...messages].reverse().find((m) => m.senderId !== userId)?.id;
  useEffect(() => {
    void markConversationReadAction({ conversationId: conversation.id }).then(() => invalidateSession());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id, lastIncoming]);

  // Realtime: new messages in this conversation (RLS-filtered by Supabase).
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`conversation:${conversation.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversation.id}` },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as { id: string; sender_id: string; body: string; created_at: string };
          setMessages((list) =>
            list.some((m) => m.id === row.id)
              ? list
              : [
                  ...list.filter((m) => !(m.pending && m.body === row.body && row.sender_id === userId)),
                  { id: row.id, senderId: row.sender_id, body: row.body, createdAt: row.created_at },
                ],
          );
        },
      )
      .subscribe((status: string) => {
        if (status !== "SUBSCRIBED") return;
        // Backfill anything that arrived before the channel was joined (or during a reconnect).
        const after = messagesRef.current.filter((m) => !m.pending).at(-1)?.createdAt ?? null;
        void fetchNewMessagesAction({ conversationId: conversation.id, after }).then((res) => {
          if (!res.ok || res.data.length === 0) return;
          setMessages((list) => {
            const known = new Set(list.map((m) => m.id));
            return [...list, ...res.data.filter((m) => !known.has(m.id))].sort((a, b) =>
              a.createdAt.localeCompare(b.createdAt),
            );
          });
        });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversation.id, userId]);

  useLayoutEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function send(event?: React.FormEvent) {
    event?.preventDefault();
    const body = text.trim();
    if (!body) return;
    const tempId = `temp-${crypto.randomUUID()}`;
    setMessages((list) => [
      ...list,
      { id: tempId, senderId: userId, body, createdAt: new Date().toISOString(), pending: true },
    ]);
    setText("");
    startSending(async () => {
      const res = await sendMessageAction({ conversationId: conversation.id, body });
      if (!res.ok) {
        setMessages((list) => list.filter((m) => m.id !== tempId));
        setText(body);
        toast.error(errorMessage(res.error));
        return;
      }
      setMessages((list) => {
        const withoutTemp = list.filter((m) => m.id !== tempId);
        return withoutTemp.some((m) => m.id === res.data.id) ? withoutTemp : [...withoutTemp, res.data];
      });
    });
  }

  const groups = useMemo(() => {
    const out: { day: string; items: UiMessage[] }[] = [];
    for (const m of messages) {
      const key = dayKey(m.createdAt);
      const last = out.at(-1);
      if (last && last.day === key) last.items.push(m);
      else out.push({ day: key, items: [m] });
    }
    return out;
  }, [messages]);

  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86_400_000).toISOString());
  const dayLabel = (d: string) => (d === today ? t("today") : d === yesterday ? t("yesterday") : formatDate(d, locale));

  return (
    <div className="flex h-[min(78dvh,760px)] flex-col">
      <header className="flex items-center gap-3 border-b p-4">
        <Button asChild variant="ghost" size="icon-sm" className="lg:hidden" aria-label={t("title")}>
          <Link href="/kabinet/xabarlar">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <Avatar className="size-10">
          {conversation.other.avatarUrl ? <AvatarImage src={conversation.other.avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-muted font-semibold">{initials(conversation.other.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{conversation.other.name ?? "AutoSavdo"}</p>
          {conversation.vehicle ? (
            <Link
              href={`/avtomobillar/${conversation.vehicle.slug}`}
              className="block truncate text-xs text-primary hover:underline"
            >
              {conversation.vehicle.title}
              {conversation.vehicle.price
                ? ` · ${formatPrice(conversation.vehicle.price, conversation.vehicle.currency as "USD", locale)}`
                : ""}
            </Link>
          ) : (
            <p className="text-xs text-muted-foreground">{t("listingRemoved")}</p>
          )}
        </div>
        {conversation.vehicle?.cover ? (
          <span className="relative hidden h-10 w-14 overflow-hidden rounded-lg sm:block">
            <Image src={conversation.vehicle.cover} alt="" fill sizes="56px" className="object-cover" />
          </span>
        ) : null}
        <ReportButton targetType="user" targetId={conversation.other.id} />
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto bg-muted/30 p-4" aria-live="polite">
        <p className="mx-auto flex max-w-md items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
          {t("safety")}
        </p>
        {groups.map((g) => (
          <div key={g.day} className="space-y-2">
            <p className="text-center text-[11px] font-medium text-muted-foreground">{dayLabel(g.day)}</p>
            {g.items.map((m) => {
              const mine = m.senderId === userId;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                      mine ? "rounded-br-md bg-primary text-white" : "rounded-bl-md bg-card",
                      m.pending && "opacity-70",
                    )}
                  >
                    <p className="break-words whitespace-pre-wrap">{m.body}</p>
                    <p className={cn("mt-1 text-right text-[10px]", mine ? "text-white/70" : "text-muted-foreground")}>
                      {new Date(m.createdAt).toLocaleTimeString(locale === "en" ? "en-GB" : "ru-RU", {
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Asia/Tashkent",
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t bg-card p-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={t("placeholder")}
          aria-label={t("placeholder")}
          rows={1}
          maxLength={2000}
          className="max-h-32 min-h-11 resize-none"
        />
        <Button type="submit" size="icon" disabled={!text.trim() || sending} aria-label={t("send")}>
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </form>
    </div>
  );
}
