import { Megaphone } from "lucide-react";

import { getPublicSettings } from "@/modules/settings/queries";

export async function MaintenanceBanner() {
  const { maintenanceBanner } = await getPublicSettings();
  if (!maintenanceBanner) return null;
  return (
    <div role="status" className="bg-primary text-primary-foreground">
      <div className="container-page flex items-center justify-center gap-2 py-2 text-center text-sm font-medium">
        <Megaphone className="size-4 shrink-0" />
        {maintenanceBanner}
      </div>
    </div>
  );
}
