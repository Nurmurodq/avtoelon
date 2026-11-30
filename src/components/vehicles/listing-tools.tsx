"use client";

import { Flag, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useSession } from "@/hooks/use-session";
import { useRouter } from "@/i18n/navigation";
import { REPORT_REASONS, type ReportReason, type ReportTarget } from "@/lib/enums";
import { createReportAction } from "@/modules/users/report-actions";
import { recordViewAction } from "@/modules/vehicles/public-actions";
import { useRecentlyViewed } from "@/stores/ui-store";

export function ShareButton({ title }: { title: string }) {
  const t = useTranslations("common");
  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // user cancelled → fall through to copy
      }
    }
    await navigator.clipboard.writeText(url);
    toast.success(t("copied"));
  }
  return (
    <Button variant="ghost" size="sm" onClick={share}>
      <Share2 className="size-4" />
      {t("share")}
    </Button>
  );
}

export function ReportButton({ targetType, targetId }: { targetType: ReportTarget; targetId: string }) {
  const t = useTranslations("report");
  const tc = useTranslations("common");
  const tChat = useTranslations("chat");
  const errorMessage = useErrorMessage();
  const { user } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("wrong_info");
  const [details, setDetails] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await createReportAction({ targetType, targetId, reason, details, website: honeypot });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(t("sent"));
      setOpen(false);
      setDetails("");
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        onClick={() => {
          if (!user) {
            toast.info(tChat("loginRequired"));
            router.push(`/kirish?next=${encodeURIComponent(window.location.pathname)}`);
            return;
          }
          setOpen(true);
        }}
      >
        <Flag className="size-4" />
        {tc("report")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("subtitle")}</DialogDescription>
          </DialogHeader>
          <RadioGroup
            value={reason}
            onValueChange={(v) => setReason(v as ReportReason)}
            className="grid grid-cols-2 gap-2.5"
          >
            {REPORT_REASONS.map((r) => (
              <div key={r} className="flex items-center gap-2">
                <RadioGroupItem id={`reason-${r}`} value={r} />
                <Label htmlFor={`reason-${r}`} className="cursor-pointer font-normal">
                  {t(`reasons.${r}`)}
                </Label>
              </div>
            ))}
          </RadioGroup>
          <Textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t("detailsPlaceholder")}
            aria-label={t("details")}
            maxLength={1000}
            rows={3}
          />
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            aria-hidden
            name="website"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button onClick={submit} disabled={pending}>
              {tc("submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Records a unique view once per browser session and remembers the listing locally. */
export function ViewTracker({
  vehicle,
}: {
  vehicle: { id: string; slug: string; title: string; image: string | null };
}) {
  const add = useRecentlyViewed((s) => s.add);
  useEffect(() => {
    add(vehicle);
    const key = `viewed:${vehicle.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage disabled
    }
    void recordViewAction({ vehicleId: vehicle.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle.id]);
  return null;
}
