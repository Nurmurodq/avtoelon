import { SearchX } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { VehicleCard, VehicleGrid, VehicleGridSkeleton } from "@/components/vehicles/vehicle-card";
import { Link } from "@/i18n/navigation";
import { groupDigits } from "@/lib/format";
import { searchParamsSchema, type SearchParams } from "@/lib/validation/vehicle";
import { getCatalog, getRegions, regionName } from "@/modules/catalog/queries";
import { searchVehicles } from "@/modules/search";
import { getPublicSettings } from "@/modules/settings/queries";

import { FilterPanel } from "./filter-panel";
import { PaginationNav } from "./pagination-nav";
import { ActiveFilterChips, MobileFilters, ResultsShell, SortSelect, type ActiveChip } from "./toolbar";

type RawSearchParams = Record<string, string | string[] | undefined>;

export function MarketplaceView(props: {
  searchParams: Promise<RawSearchParams>;
  lockedBrand?: string;
  basePath: string;
}) {
  return (
    <div className="container-page py-8">
      <Suspense fallback={<MarketplaceSkeleton />}>
        <Marketplace {...props} />
      </Suspense>
    </div>
  );
}

function MarketplaceSkeleton() {
  return (
    <>
      <div className="skeleton-shimmer mb-6 h-9 w-72 rounded-lg" />
      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        <div className="skeleton-shimmer hidden h-[640px] rounded-2xl lg:block" />
        <VehicleGridSkeleton count={9} />
      </div>
    </>
  );
}

function toQuery(raw: RawSearchParams): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value && k !== "page") query[k] = value;
  }
  return query;
}

async function buildChips(params: SearchParams, lockedBrand: string | undefined): Promise<ActiveChip[]> {
  const [tv, tf, catalog, regions, locale] = await Promise.all([
    getTranslations("vehicle"),
    getTranslations("filters"),
    getCatalog(),
    getRegions(),
    getLocale(),
  ]);
  const chips: ActiveChip[] = [];
  const brand = catalog.find((b) => b.slug === params.brand);
  if (brand && !lockedBrand) chips.push({ key: "brand", label: brand.name });
  const model = brand?.models.find((m) => m.slug === params.model);
  if (model) chips.push({ key: "model", label: model.name });
  if (params.q) chips.push({ key: "q", label: `“${params.q}”` });
  if (params.region)
    chips.push({
      key: "region",
      label: regionName(
        regions.find((r) => r.code === params.region),
        locale,
      ),
    });
  if (params.priceMin !== undefined) chips.push({ key: "priceMin", label: `≥ $${groupDigits(params.priceMin)}` });
  if (params.priceMax !== undefined) chips.push({ key: "priceMax", label: `≤ $${groupDigits(params.priceMax)}` });
  if (params.yearMin !== undefined)
    chips.push({ key: "yearMin", label: `${params.yearMin} ${tf("year").toLowerCase()} ≥` });
  if (params.yearMax !== undefined) chips.push({ key: "yearMax", label: `≤ ${params.yearMax}` });
  if (params.mileageMax !== undefined)
    chips.push({ key: "mileageMax", label: `≤ ${groupDigits(params.mileageMax)} km` });
  for (const v of params.fuel) chips.push({ key: "fuel", value: v, label: tv(`fuelTypes.${v}` as never) });
  for (const v of params.transmission)
    chips.push({ key: "transmission", value: v, label: tv(`transmissions.${v}` as never) });
  for (const v of params.body) chips.push({ key: "body", value: v, label: tv(`bodyTypes.${v}` as never) });
  for (const v of params.condition) chips.push({ key: "condition", value: v, label: tv(`conditions.${v}` as never) });
  for (const v of params.drive) chips.push({ key: "drive", value: v, label: tv(`driveTypes.${v}` as never) });
  for (const v of params.color) chips.push({ key: "color", value: v, label: tv(`colors.${v}` as never) });
  if (params.seller)
    chips.push({ key: "seller", label: params.seller === "dealer" ? tf("sellerDealer") : tf("sellerPrivate") });
  if (params.credit) chips.push({ key: "credit", label: tf("credit") });
  if (params.exchange) chips.push({ key: "exchange", label: tf("exchange") });
  if (params.customs) chips.push({ key: "customs", label: tf("customs") });
  return chips;
}

async function Marketplace({
  searchParams,
  lockedBrand,
  basePath,
}: {
  searchParams: Promise<RawSearchParams>;
  lockedBrand?: string;
  basePath: string;
}) {
  const raw = await searchParams;
  const params = searchParamsSchema.parse({ ...raw, ...(lockedBrand ? { brand: lockedBrand } : {}) });

  const [t, tc, locale, catalog, regions, settings, result, chips] = await Promise.all([
    getTranslations("filters"),
    getTranslations("common"),
    getLocale(),
    getCatalog(),
    getRegions(),
    getPublicSettings(),
    searchVehicles(params),
    buildChips(params, lockedBrand),
  ]);

  const brand = catalog.find((b) => b.slug === params.brand);
  const title = brand ? t("brandCarsForSale", { brand: brand.name }) : t("carsForSale");
  const regionLabel = (code: string | null) =>
    regionName(
      regions.find((r) => r.code === code),
      locale,
    );

  return (
    <>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {t("resultsTitle", { count: result.total })}
          </p>
        </div>
        <div className="flex gap-2">
          <MobileFilters catalog={catalog} regions={regions} lockedBrand={lockedBrand} activeCount={chips.length} />
          <SortSelect />
        </div>
      </div>

      <div className="mb-6">
        <ActiveFilterChips chips={chips} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        <aside className="hidden self-start lg:sticky lg:top-20 lg:block">
          <div className="max-h-[calc(100dvh-6rem)] [scrollbar-width:thin] overflow-y-auto rounded-2xl border border-border/70 bg-card p-5 shadow-card">
            <FilterPanel catalog={catalog} regions={regions} lockedBrand={lockedBrand} />
          </div>
        </aside>

        <ResultsShell>
          {result.items.length === 0 ? (
            <Empty className="rounded-2xl border border-dashed py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX />
                </EmptyMedia>
                <EmptyTitle>{t("noResultsTitle")}</EmptyTitle>
                <EmptyDescription>{t("noResultsText")}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild variant="outline">
                  <Link href={basePath}>{t("clearAll")}</Link>
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <VehicleGrid className="xl:grid-cols-3">
                {result.items.map((v, i) => (
                  <VehicleCard
                    key={v.id}
                    vehicle={v}
                    rate={settings.usdUzsRate}
                    locale={locale}
                    priority={i < 3}
                    regionLabel={regionLabel(v.regionCode)}
                  />
                ))}
              </VehicleGrid>
              <PaginationNav
                page={result.page}
                totalPages={result.totalPages}
                basePath={basePath}
                query={toQuery(raw)}
              />
              <p className="mt-4 text-center text-xs text-muted-foreground">
                {tc("page")} {result.page} / {result.totalPages}
              </p>
            </>
          )}
        </ResultsShell>
      </div>
    </>
  );
}
