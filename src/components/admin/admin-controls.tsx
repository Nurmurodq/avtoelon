"use client";

import { Ban, Check, Crown, Flame, Loader2, RefreshCw, Rocket, ShieldOff, UserCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useRouter } from "@/i18n/navigation";
import { PROMOTION_TYPES, USER_ROLES, type AccountStatus, type PromotionType, type UserRole } from "@/lib/enums";
import {
  approveVehicleAction,
  blockVehicleAction,
  grantPromotionAction,
  reindexSearchAction,
  rejectVehicleAction,
  revokePromotionAction,
  reviewDealershipAction,
  updateReportAction,
  updateUserRoleAction,
  updateUserStatusAction,
} from "@/modules/admin/actions";
import type { ActionResult } from "@/server/action";

import { ReasonDialog } from "./reason-dialog";

function useRunner() {
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult<unknown>>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(success);
      router.refresh();
    });
  return { pending, run };
}

export function ModerationButtons({ vehicleId }: { vehicleId: string }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending, run } = useRunner();
  const [dialog, setDialog] = useState<null | "reject" | "block">(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        onClick={() => run(() => approveVehicleAction({ vehicleId }), t("approved"))}
        disabled={pending}
        data-testid="approve"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
        {t("approve")}
      </Button>
      <Button size="sm" variant="outline" onClick={() => setDialog("reject")} disabled={pending}>
        <X className="size-4" />
        {t("reject")}
      </Button>
      <Button size="sm" variant="destructive" onClick={() => setDialog("block")} disabled={pending}>
        <Ban className="size-4" />
        {t("block")}
      </Button>
      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "block" ? t("block") : t("reject")}
        placeholder={t("rejectReasonPlaceholder")}
        confirmLabel={tc("confirm")}
        cancelLabel={tc("cancel")}
        destructive={dialog === "block"}
        onConfirm={(reason) => {
          const kind = dialog;
          setDialog(null);
          if (kind === "reject") run(() => rejectVehicleAction({ vehicleId, reason }), t("rejected"));
          else run(() => blockVehicleAction({ vehicleId, reason }), t("blocked"));
        }}
      />
    </div>
  );
}

const PROMO_ICON = { featured: Crown, top: Rocket, urgent: Flame } as const;

export function PromotionControls({ vehicleId, active }: { vehicleId: string; active: PromotionType[] }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending, run } = useRunner();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<PromotionType>("featured");
  const [days, setDays] = useState("7");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {active.map((p) => {
        const Icon = PROMO_ICON[p];
        return (
          <button
            key={p}
            type="button"
            title={`${t("unfeature")}: ${t(`promoTypes.${p}`)}`}
            disabled={pending}
            onClick={() => run(() => revokePromotionAction({ vehicleId, type: p }), t("promoRevoked"))}
            className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
          >
            <Icon className="size-3" />
            {p.toUpperCase()}
            <X className="size-3" />
          </button>
        );
      })}
      <Button size="xs" variant="outline" onClick={() => setOpen(true)} disabled={pending}>
        <Crown className="size-3" />
        {t("feature")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("feature")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("promoType")}</Label>
              <Select value={type} onValueChange={(v) => setType(v as PromotionType)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROMOTION_TYPES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`promoTypes.${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-days">{t("promoDays")}</Label>
              <Input
                id="promo-days"
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button
              disabled={!days}
              onClick={() => {
                setOpen(false);
                run(() => grantPromotionAction({ vehicleId, type, days: Number(days) }), t("promoGranted"));
              }}
            >
              {tc("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function UserControls({
  userId,
  role,
  status,
  canManageRoles,
  isSelf,
}: {
  userId: string;
  role: UserRole;
  status: AccountStatus;
  canManageRoles: boolean;
  isSelf: boolean;
}) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending, run } = useRunner();
  const [dialog, setDialog] = useState<null | "suspended" | "banned">(null);
  if (isSelf) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canManageRoles ? (
        <Select
          value={role}
          onValueChange={(v) => run(() => updateUserRoleAction({ userId, role: v as UserRole }), t("userUpdated"))}
          disabled={pending}
        >
          <SelectTrigger size="sm" className="w-36" aria-label={t("changeRole")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {USER_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {t(`roles.${r}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {status === "active" ? (
        <>
          <Button size="xs" variant="outline" onClick={() => setDialog("suspended")} disabled={pending}>
            <ShieldOff className="size-3" />
            {t("suspend")}
          </Button>
          {canManageRoles ? (
            <Button size="xs" variant="destructive" onClick={() => setDialog("banned")} disabled={pending}>
              <Ban className="size-3" />
              {t("ban")}
            </Button>
          ) : null}
        </>
      ) : (
        <Button
          size="xs"
          variant="outline"
          onClick={() => run(() => updateUserStatusAction({ userId, status: "active" }), t("userUpdated"))}
          disabled={pending}
        >
          <UserCheck className="size-3" />
          {t("restore")}
        </Button>
      )}
      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "banned" ? t("ban") : t("suspend")}
        placeholder={t("reason")}
        confirmLabel={tc("confirm")}
        cancelLabel={tc("cancel")}
        destructive
        onConfirm={(reason) => {
          const status = dialog!;
          setDialog(null);
          run(() => updateUserStatusAction({ userId, status, reason }), t("userUpdated"));
        }}
      />
    </div>
  );
}

export function DealerControls({ dealershipId, status }: { dealershipId: string; status: string }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending, run } = useRunner();
  const [dialog, setDialog] = useState<null | "reject" | "suspend">(null);
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "verified" ? (
        <Button
          size="xs"
          onClick={() => run(() => reviewDealershipAction({ dealershipId, decision: "verify" }), t("dealerVerified"))}
          disabled={pending}
        >
          <Check className="size-3" />
          {t("verify")}
        </Button>
      ) : null}
      {status === "pending" ? (
        <Button size="xs" variant="outline" onClick={() => setDialog("reject")} disabled={pending}>
          <X className="size-3" />
          {t("reject")}
        </Button>
      ) : null}
      {status === "verified" ? (
        <Button size="xs" variant="destructive" onClick={() => setDialog("suspend")} disabled={pending}>
          <ShieldOff className="size-3" />
          {t("suspendDealer")}
        </Button>
      ) : null}
      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "suspend" ? t("suspendDealer") : t("reject")}
        placeholder={t("reason")}
        confirmLabel={tc("confirm")}
        cancelLabel={tc("cancel")}
        destructive
        onConfirm={(reason) => {
          const decision = dialog!;
          setDialog(null);
          run(
            () => reviewDealershipAction({ dealershipId, decision, reason }),
            decision === "reject" ? t("dealerRejected") : t("dealerSuspended"),
          );
        }}
      />
    </div>
  );
}

export function ReportControls({ reportId }: { reportId: string }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const { pending, run } = useRunner();
  const [dialog, setDialog] = useState<null | "resolved" | "dismissed">(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="xs" onClick={() => setDialog("resolved")} disabled={pending}>
        <Check className="size-3" />
        {t("resolve")}
      </Button>
      <Button size="xs" variant="outline" onClick={() => setDialog("dismissed")} disabled={pending}>
        <X className="size-3" />
        {t("dismiss")}
      </Button>
      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "resolved" ? t("resolve") : t("dismiss")}
        placeholder={t("resolution")}
        confirmLabel={tc("confirm")}
        cancelLabel={tc("cancel")}
        optional
        onConfirm={(note) => {
          const status = dialog!;
          setDialog(null);
          run(() => updateReportAction({ reportId, status, note: note || undefined }), t("reportUpdated"));
        }}
      />
    </div>
  );
}

export function ReindexButton() {
  const t = useTranslations("admin");
  const errorMessage = useErrorMessage();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await reindexSearchAction();
          if (!res.ok) toast.error(errorMessage(res.error));
          else toast.success(t("reindexed", { count: res.data.indexed }));
        })
      }
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
      {t("reindex")}
    </Button>
  );
}
