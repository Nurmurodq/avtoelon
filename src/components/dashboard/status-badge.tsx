import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type { VehicleStatus } from "@/lib/enums";

const VARIANT: Record<VehicleStatus, "success" | "warning" | "destructive" | "muted" | "info" | "secondary"> = {
  active: "success",
  pending: "warning",
  draft: "muted",
  rejected: "destructive",
  paused: "secondary",
  sold: "info",
  expired: "muted",
  archived: "muted",
};

export function StatusBadge({ status }: { status: VehicleStatus }) {
  const t = useTranslations("dashboard.statuses");
  return <Badge variant={VARIANT[status]}>{t(status)}</Badge>;
}
