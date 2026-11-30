import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { DealerCard } from "@/components/dealers/dealer-card";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { alternatesFor } from "@/lib/seo";
import { getVerifiedDealers } from "@/modules/dealerships/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/dilerlar">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return {
    title: t("dealersTitle"),
    description: t("dealersDescription"),
    alternates: alternatesFor("/dilerlar", locale),
  };
}

async function DealerList() {
  await connection();
  const [dealers, locale, t] = await Promise.all([getVerifiedDealers(), getLocale(), getTranslations("dealers")]);
  if (dealers.length === 0) {
    return (
      <Empty className="rounded-3xl border border-dashed py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Building2 />
          </EmptyMedia>
          <EmptyTitle>{t("empty")}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {dealers.map((d) => (
        <DealerCard key={d.id} dealer={d} locale={locale} />
      ))}
    </div>
  );
}

export default async function DealersPage() {
  const t = await getTranslations("dealers");
  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/kabinet/diler">
            <Building2 className="size-4" />
            {t("becomeDealer")}
          </Link>
        </Button>
      </div>
      <Suspense
        fallback={
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="skeleton-shimmer h-72 rounded-3xl" />
            ))}
          </div>
        }
      >
        <DealerList />
      </Suspense>
    </div>
  );
}
