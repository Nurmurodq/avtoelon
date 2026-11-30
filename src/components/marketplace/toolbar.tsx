"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { SORT_OPTIONS } from "@/lib/vehicle-options";
import type { CatalogBrand, RegionOption } from "@/modules/catalog/queries";
import { useMarketplaceUi } from "@/stores/ui-store";

import { FilterPanel } from "./filter-panel";
import { useFilterNavigation } from "./use-filter-navigation";

export function SortSelect() {
  const t = useTranslations("filters");
  const { searchParams, update } = useFilterNavigation();
  return (
    <Select
      value={searchParams.get("sort") ?? "newest"}
      onValueChange={(v) => update({ sort: v === "newest" ? null : v })}
    >
      <SelectTrigger className="w-full sm:w-56" aria-label={t("sort")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {SORT_OPTIONS.map((s) => (
          <SelectItem key={s} value={s}>
            {t(`sortOptions.${s}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MobileFilters({
  catalog,
  regions,
  lockedBrand,
  activeCount,
}: {
  catalog: CatalogBrand[];
  regions: RegionOption[];
  lockedBrand?: string;
  activeCount: number;
}) {
  const t = useTranslations("filters");
  const open = useMarketplaceUi((s) => s.filtersOpen);
  const setOpen = useMarketplaceUi((s) => s.setFiltersOpen);
  return (
    <>
      <Button variant="outline" className="lg:hidden" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="size-4" />
        {t("title")}
        {activeCount > 0 ? (
          <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-white">
            {activeCount}
          </span>
        ) : null}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="flex h-[88dvh] flex-col gap-0 rounded-t-3xl p-0 data-[side=bottom]:h-[88dvh]"
        >
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>{t("title")}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5">
            <FilterPanel catalog={catalog} regions={regions} lockedBrand={lockedBrand} onApply={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export type ActiveChip = { key: string; value?: string; label: string };

export function ActiveFilterChips({ chips }: { chips: ActiveChip[] }) {
  const t = useTranslations("filters");
  const { searchParams, update, clear } = useFilterNavigation();
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t("activeFilters")}>
      {chips.map((chip) => (
        <button
          key={`${chip.key}:${chip.value ?? ""}`}
          type="button"
          onClick={() => {
            if (chip.value) {
              const list = (searchParams.get(chip.key) ?? "").split(",").filter((v) => v && v !== chip.value);
              update({ [chip.key]: list });
            } else {
              update({ [chip.key]: null, ...(chip.key === "brand" ? { model: null } : {}) });
            }
          }}
          className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15"
        >
          {chip.label}
          <X className="size-3" />
        </button>
      ))}
      <button
        type="button"
        onClick={clear}
        className="text-xs font-medium text-muted-foreground underline-offset-2 hover:underline"
      >
        {t("clearAll")}
      </button>
    </div>
  );
}

/** Dims stale results while a new filter navigation is loading. */
export function ResultsShell({ children }: { children: React.ReactNode }) {
  const pending = useMarketplaceUi((s) => s.pending);
  return (
    <div
      aria-busy={pending}
      className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-50")}
    >
      {children}
    </div>
  );
}
