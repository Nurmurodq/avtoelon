import { Crown, Flame, Rocket } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

export function PromoBadges({
  isFeatured,
  isTop,
  isUrgent,
  className,
}: {
  isFeatured?: boolean;
  isTop?: boolean;
  isUrgent?: boolean;
  className?: string;
}) {
  const t = useTranslations("vehicle.badges");
  if (!isFeatured && !isTop && !isUrgent) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {isFeatured ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-amber-400 to-amber-500 px-2 py-0.5 text-[11px] font-bold tracking-wide text-ink uppercase shadow-sm">
          <Crown className="size-3" />
          {t("featured")}
        </span>
      ) : null}
      {isTop ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase shadow-sm">
          <Rocket className="size-3" />
          {t("top")}
        </span>
      ) : null}
      {isUrgent ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
          <Flame className="size-3" />
          {t("urgent")}
        </span>
      ) : null}
    </div>
  );
}
