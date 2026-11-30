"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";

import { track } from "@/components/analytics/analytics-provider";
import { useSession, useUpdateSession } from "@/hooks/use-session";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { toggleFavoriteAction } from "@/modules/favorites/actions";

export function FavoriteButton({
  vehicleId,
  className,
  variant = "overlay",
}: {
  vehicleId: string;
  className?: string;
  variant?: "overlay" | "outline";
}) {
  const t = useTranslations("vehicle");
  const tErr = useTranslations("errors");
  const { user, favoriteIds, refetch } = useSession();
  const updateSession = useUpdateSession();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = favoriteIds.includes(vehicleId);

  function setLocal(next: boolean) {
    updateSession((prev) => ({
      ...prev,
      favoriteIds: next
        ? [...new Set([...prev.favoriteIds, vehicleId])]
        : prev.favoriteIds.filter((id) => id !== vehicleId),
    }));
  }

  async function toggle(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    // The session may still be loading right after navigation: resolve it before deciding.
    const current = user ?? (await refetch()).data?.user ?? null;
    if (!current) {
      toast.info(t("loginToFavorite"));
      router.push(`/kirish?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    const next = !active;
    setLocal(next); // optimistic
    startTransition(async () => {
      const res = await toggleFavoriteAction({ vehicleId, favorite: next });
      if (!res.ok) {
        setLocal(!next);
        toast.error(tErr(res.error.code));
        return;
      }
      track(next ? "favorite_added" : "favorite_removed", { vehicleId });
      toast.success(next ? t("favoriteAdded") : t("favoriteRemoved"));
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={active}
      aria-label={active ? t("removeFavorite") : t("addFavorite")}
      className={cn(
        "grid place-items-center rounded-full transition-all active:scale-90 disabled:opacity-70",
        variant === "overlay" && "size-9 bg-white/90 text-ink shadow-md backdrop-blur hover:bg-white",
        variant === "outline" && "size-11 border border-border bg-background hover:bg-muted",
        className,
      )}
    >
      <Heart className={cn("size-[18px] transition-colors", active && "fill-red-500 text-red-500")} />
    </button>
  );
}
