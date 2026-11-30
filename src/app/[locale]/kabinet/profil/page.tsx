import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import type { AppLocale } from "@/i18n/routing";
import { getRegions } from "@/modules/catalog/queries";
import { requirePageUser } from "@/server/page-auth";

async function Profile() {
  const user = await requirePageUser("/kabinet/profil");
  const [t, regions, [profile]] = await Promise.all([
    getTranslations("dashboard"),
    getRegions(),
    db.select().from(profiles).where(eq(profiles.id, user.id)).limit(1),
  ]);
  if (!profile) return null;
  return (
    <>
      <PageHeader title={t("profileTitle")} />
      <ProfileForm
        regions={regions}
        phone={profile.phone}
        email={profile.email}
        avatarUrl={profile.avatarUrl}
        defaults={{
          fullName: profile.fullName ?? "",
          bio: profile.bio ?? "",
          telegram: profile.telegram ?? "",
          regionCode: profile.regionCode,
          city: profile.city ?? "",
          locale: profile.locale as AppLocale,
          emailNotifications: profile.emailNotifications,
        }}
      />
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Profile />
    </Suspense>
  );
}
