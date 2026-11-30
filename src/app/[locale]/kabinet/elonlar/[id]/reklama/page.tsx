import { ArrowLeft } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { PromoteForm } from "@/components/dashboard/promote-form";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { brands, models, vehicles } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { getActivePlans } from "@/modules/payments/queries";
import { availableProviders } from "@/modules/payments/service";
import { requirePageUser } from "@/server/page-auth";

async function Promote({ params }: { params: PageProps<"/[locale]/kabinet/elonlar/[id]/reklama">["params"] }) {
  const { id } = await params;
  const user = await requirePageUser(`/kabinet/elonlar/${id}/reklama`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [vehicle] = await db
    .select({ id: vehicles.id, status: vehicles.status, brand: brands.name, model: models.name, year: vehicles.year })
    .from(vehicles)
    .innerJoin(brands, eq(brands.id, vehicles.brandId))
    .innerJoin(models, eq(models.id, vehicles.modelId))
    .where(and(eq(vehicles.id, id), eq(vehicles.ownerId, user.id)))
    .limit(1);
  if (!vehicle) notFound();
  const [t, tc, plans] = await Promise.all([getTranslations("promote"), getTranslations("common"), getActivePlans()]);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={`${vehicle.brand} ${vehicle.model} ${vehicle.year} · ${t("subtitle")}`}
        actions={
          <Button asChild variant="ghost">
            <Link href="/kabinet/elonlar">
              <ArrowLeft className="size-4" />
              {tc("back")}
            </Link>
          </Button>
        }
      />
      {vehicle.status !== "active" ? (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{t("onlyActive")}</p>
      ) : (
        <PromoteForm vehicleId={vehicle.id} plans={plans} providers={availableProviders()} />
      )}
    </>
  );
}

export default function PromotePage({ params }: PageProps<"/[locale]/kabinet/elonlar/[id]/reklama">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Promote params={params} />
    </Suspense>
  );
}
