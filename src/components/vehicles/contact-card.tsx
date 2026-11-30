"use client";

import { BadgeCheck, MessageCircle, Phone, Settings2, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { track } from "@/components/analytics/analytics-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useSession } from "@/hooks/use-session";
import { Link, useRouter } from "@/i18n/navigation";
import { formatUzPhone } from "@/lib/phone";
import { startConversationAction } from "@/modules/messaging/actions";
import { revealPhoneAction } from "@/modules/vehicles/public-actions";

export function ContactActions({
  vehicleId,
  ownerId,
  showPhone,
  sold,
  vehicleTitle,
}: {
  vehicleId: string;
  ownerId: string;
  showPhone: boolean;
  sold: boolean;
  vehicleTitle: string;
}) {
  const t = useTranslations("vehicle");
  const tc = useTranslations("chat");
  const errorMessage = useErrorMessage();
  const { user } = useSession();
  const router = useRouter();
  const [phone, setPhone] = useState<string | null>(null);
  const [phonePending, startPhone] = useTransition();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(tc("startPlaceholder"));
  const [sending, startSending] = useTransition();

  if (user?.id === ownerId) {
    return (
      <div className="rounded-2xl bg-primary/5 p-4 text-sm">
        <p className="font-medium text-primary">{t("yourListing")}</p>
        <Button asChild variant="outline" className="mt-3 w-full">
          <Link href="/kabinet/elonlar">
            <Settings2 className="size-4" />
            {t("manageListing")}
          </Link>
        </Button>
      </div>
    );
  }
  if (sold) return null;

  function reveal() {
    startPhone(async () => {
      const res = await revealPhoneAction({ vehicleId });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      setPhone(res.data.phone);
      track("phone_revealed", { vehicleId });
    });
  }

  function openChat() {
    if (!user) {
      toast.info(tc("loginRequired"));
      router.push(`/kirish?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setOpen(true);
  }

  function send(text: string) {
    startSending(async () => {
      const res = await startConversationAction({ vehicleId, body: text });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      track("conversation_started", { vehicleId });
      setOpen(false);
      router.push(`/kabinet/xabarlar/${res.data.conversationId}`);
    });
  }

  return (
    <div className="space-y-2.5">
      {showPhone ? (
        phone ? (
          <Button asChild size="lg" className="w-full bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-600/90">
            <a href={`tel:${phone}`}>
              <Phone className="size-4" />
              {formatUzPhone(phone)}
            </a>
          </Button>
        ) : (
          <Button size="lg" className="w-full" onClick={reveal} disabled={phonePending}>
            <Phone className="size-4" />
            {t("showPhone")}
          </Button>
        )
      ) : (
        <p className="rounded-xl bg-muted p-3 text-center text-xs text-muted-foreground">{t("phoneHidden")}</p>
      )}
      <Button size="lg" variant="outline" className="w-full" onClick={openChat}>
        <MessageCircle className="size-4" />
        {t("writeMessage")}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tc("startTitle")}</DialogTitle>
            <DialogDescription>{vehicleTitle}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {(["available", "price", "inspect"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setMessage(tc(`quickReplies.${k}`))}
                className="rounded-full border px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary"
              >
                {tc(`quickReplies.${k}`)}
              </button>
            ))}
          </div>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            maxLength={2000}
            aria-label={tc("placeholder")}
          />
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
            {tc("safety")}
          </p>
          <DialogFooter>
            <Button onClick={() => send(message.trim())} disabled={sending || !message.trim()}>
              {tc("send")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function VerifiedDealerBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
      <BadgeCheck className="size-3.5" />
      {label}
    </span>
  );
}
