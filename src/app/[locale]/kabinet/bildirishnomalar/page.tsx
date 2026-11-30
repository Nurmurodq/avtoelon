import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { NotificationList } from "@/components/dashboard/notification-list";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { getNotifications } from "@/modules/notifications/queries";
import { requirePageUser } from "@/server/page-auth";

async function Notifications() {
  const user = await requirePageUser("/kabinet/bildirishnomalar");
  const [t, items] = await Promise.all([getTranslations("dashboard"), getNotifications(user.id)]);
  return (
    <>
      <PageHeader title={t("notificationsTitle")} />
      <NotificationList initial={items} />
    </>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Notifications />
    </Suspense>
  );
}
