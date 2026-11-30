"use client";

import {
  BarChart3,
  CheckCircle2,
  Eye,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Rocket,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useErrorMessage } from "@/hooks/use-error-message";
import { Link, useRouter } from "@/i18n/navigation";
import type { VehicleStatus } from "@/lib/enums";
import { changeListingStatusAction, submitVehicleAction } from "@/modules/vehicles/actions";

export function ListingActions({ id, slug, status }: { id: string; slug: string; status: VehicleStatus }) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "delete" | "sold">(null);

  function run(command: "pause" | "resume" | "sold" | "delete") {
    startTransition(async () => {
      const res = await changeListingStatusAction({ vehicleId: id, command });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(t("statusChanged"));
      setConfirm(null);
      router.refresh();
    });
  }

  function renew() {
    startTransition(async () => {
      const res = await submitVehicleAction({ vehicleId: id });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(t("statusChanged"));
      router.refresh();
    });
  }

  const editable = ["draft", "pending", "active", "paused", "rejected", "expired"].includes(status);

  return (
    <>
      <div className="flex items-center gap-2">
        {status === "active" ? (
          <Button asChild size="sm" variant="outline" className="hidden sm:inline-flex">
            <Link href={`/kabinet/elonlar/${id}/reklama`}>
              <Rocket className="size-3.5" />
              {t("actions.promote")}
            </Link>
          </Button>
        ) : null}
        {status === "draft" ? (
          <Button asChild size="sm">
            <Link href={`/sotish?id=${id}`}>{t("actions.continue")}</Link>
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label={tc("actions")} disabled={pending}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {status === "active" || status === "sold" ? (
              <DropdownMenuItem asChild>
                <Link href={`/avtomobillar/${slug}`}>
                  <Eye className="size-4" />
                  {t("actions.view")}
                </Link>
              </DropdownMenuItem>
            ) : null}
            {editable ? (
              <DropdownMenuItem asChild>
                <Link href={`/sotish?id=${id}`}>
                  <Pencil className="size-4" />
                  {t("actions.edit")}
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem asChild>
              <Link href={`/kabinet/elonlar/${id}/statistika`}>
                <BarChart3 className="size-4" />
                {t("actions.stats")}
              </Link>
            </DropdownMenuItem>
            {status === "active" ? (
              <DropdownMenuItem asChild>
                <Link href={`/kabinet/elonlar/${id}/reklama`}>
                  <Rocket className="size-4" />
                  {t("actions.promote")}
                </Link>
              </DropdownMenuItem>
            ) : null}
            {status === "active" ? (
              <DropdownMenuItem onSelect={() => run("pause")}>
                <Pause className="size-4" />
                {t("actions.pause")}
              </DropdownMenuItem>
            ) : null}
            {status === "paused" ? (
              <DropdownMenuItem onSelect={() => run("resume")}>
                <Play className="size-4" />
                {t("actions.resume")}
              </DropdownMenuItem>
            ) : null}
            {status === "expired" || status === "rejected" ? (
              <DropdownMenuItem onSelect={renew}>
                <RefreshCw className="size-4" />
                {t("actions.renew")}
              </DropdownMenuItem>
            ) : null}
            {status === "active" || status === "paused" || status === "expired" ? (
              <DropdownMenuItem onSelect={() => setConfirm("sold")}>
                <CheckCircle2 className="size-4" />
                {t("actions.sold")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
              <Trash2 className="size-4" />
              {t("actions.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete" ? t("confirmDeleteTitle") : t("confirmSoldTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete" ? t("confirmDeleteText") : t("confirmSoldText")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              className={confirm === "delete" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
              onClick={(e) => {
                e.preventDefault();
                if (confirm) run(confirm);
              }}
            >
              {tc("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
