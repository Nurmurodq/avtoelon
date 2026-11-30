"use client";

import { Check, RotateCcw, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  BODY_TYPES,
  COLORS,
  CONDITIONS,
  DRIVE_TYPES,
  FUEL_TYPES,
  MIN_YEAR,
  TRANSMISSIONS,
} from "@/lib/vehicle-options";
import type { CatalogBrand, RegionOption } from "@/modules/catalog/queries";

import { useFilterNavigation } from "./use-filter-navigation";

const ANY = "__any";
const MILEAGE_OPTIONS = [10000, 30000, 50000, 100000, 150000, 200000];

function csv(value: string | null): string[] {
  return value ? value.split(",").filter(Boolean) : [];
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `fg-${useId()}`;
  return (
    <div role="group" aria-labelledby={id} className="border-b border-border/70 py-5 first:pt-0 last:border-b-0">
      <p id={id} className="mb-3 text-sm font-semibold">
        {title}
      </p>
      {children}
    </div>
  );
}

function RangeInputs({
  minKey,
  maxKey,
  minPlaceholder,
  maxPlaceholder,
}: {
  minKey: string;
  maxKey: string;
  minPlaceholder: string;
  maxPlaceholder: string;
}) {
  const { searchParams, update } = useFilterNavigation();
  // Re-mounted (via key) whenever the URL values change, so local state starts in sync.
  const [min, setMin] = useState(searchParams.get(minKey) ?? "");
  const [max, setMax] = useState(searchParams.get(maxKey) ?? "");

  const commit = () => {
    if ((searchParams.get(minKey) ?? "") === min && (searchParams.get(maxKey) ?? "") === max) return;
    update({ [minKey]: min || null, [maxKey]: max || null });
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      {[
        { value: min, set: setMin, placeholder: minPlaceholder, label: minKey },
        { value: max, set: setMax, placeholder: maxPlaceholder, label: maxKey },
      ].map((f) => (
        <Input
          key={f.label}
          inputMode="numeric"
          aria-label={f.placeholder}
          placeholder={f.placeholder}
          value={f.value}
          onChange={(e) => f.set(e.target.value.replace(/\D/g, "").slice(0, 9))}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
      ))}
    </div>
  );
}

export function FilterPanel({
  catalog,
  regions,
  lockedBrand,
  onApply,
}: {
  catalog: CatalogBrand[];
  regions: RegionOption[];
  lockedBrand?: string;
  onApply?: () => void;
}) {
  const t = useTranslations("filters");
  const tv = useTranslations("vehicle");
  const locale = useLocale();
  const { searchParams, update, clear } = useFilterNavigation();
  // Desktop sidebar and mobile sheet render this panel simultaneously → unique ids.
  const uid = useId();

  const brand = lockedBrand ?? searchParams.get("brand") ?? ANY;
  const model = searchParams.get("model") ?? ANY;
  const models = useMemo(() => catalog.find((b) => b.slug === brand)?.models ?? [], [catalog, brand]);
  const years = useMemo(() => {
    const now = new Date().getFullYear() + 1;
    return Array.from({ length: now - MIN_YEAR + 1 }, (_, i) => now - i);
  }, []);

  const urlQ = searchParams.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [prevUrlQ, setPrevUrlQ] = useState(urlQ);
  if (prevUrlQ !== urlQ) {
    setPrevUrlQ(urlQ);
    setQ(urlQ);
  }

  const toggleCsv = (key: string, value: string) => {
    const list = csv(searchParams.get(key));
    update({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };

  const checkboxList = (key: string, values: readonly string[], label: (v: string) => string) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      {values.map((v) => {
        const id = `${uid}-${key}-${v}`;
        const checked = csv(searchParams.get(key)).includes(v);
        return (
          <div key={v} className="flex items-center gap-2">
            <Checkbox id={id} checked={checked} onCheckedChange={() => toggleCsv(key, v)} />
            <Label htmlFor={id} className="cursor-pointer text-sm font-normal">
              {label(v)}
            </Label>
          </div>
        );
      })}
    </div>
  );

  const regionLabel = (r: RegionOption) => (locale === "ru" ? r.nameRu : locale === "en" ? r.nameEn : r.nameUz);

  return (
    <div className="flex flex-col">
      <form
        className="relative mb-5"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: q.trim() || null });
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => q.trim() !== (searchParams.get("q") ?? "") && update({ q: q.trim() || null })}
          placeholder={t("keyword")}
          aria-label={t("keyword")}
          className="pl-9"
          maxLength={100}
        />
      </form>

      <FilterGroup title={`${t("brand")} / ${t("model")}`}>
        <div className="space-y-2">
          <Select
            value={brand}
            disabled={Boolean(lockedBrand)}
            onValueChange={(v) => update({ brand: v === ANY ? null : v, model: null })}
          >
            <SelectTrigger className="w-full" aria-label={t("brand")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={ANY}>
                {t("brand")}: {t("sellerAll")}
              </SelectItem>
              {catalog.map((b) => (
                <SelectItem key={b.slug} value={b.slug}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={model} disabled={brand === ANY} onValueChange={(v) => update({ model: v === ANY ? null : v })}>
            <SelectTrigger className="w-full" aria-label={t("model")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              <SelectItem value={ANY}>
                {t("model")}: {t("sellerAll")}
              </SelectItem>
              {models.map((m) => (
                <SelectItem key={m.slug} value={m.slug}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </FilterGroup>

      <FilterGroup title={t("price")}>
        <RangeInputs
          key={`${searchParams.get("priceMin") ?? ""}|${searchParams.get("priceMax") ?? ""}`}
          minKey="priceMin"
          maxKey="priceMax"
          minPlaceholder={t("min")}
          maxPlaceholder={t("max")}
        />
      </FilterGroup>

      <FilterGroup title={t("year")}>
        <div className="grid grid-cols-2 gap-2">
          {(["yearMin", "yearMax"] as const).map((key) => (
            <Select
              key={key}
              value={searchParams.get(key) ?? ANY}
              onValueChange={(v) => update({ [key]: v === ANY ? null : v })}
            >
              <SelectTrigger className="w-full" aria-label={`${t("year")} ${key === "yearMin" ? t("min") : t("max")}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={ANY}>{key === "yearMin" ? t("min") : t("max")}</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title={t("mileage")}>
        <Select
          value={searchParams.get("mileageMax") ?? ANY}
          onValueChange={(v) => update({ mileageMax: v === ANY ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label={t("mileage")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t("sellerAll")}</SelectItem>
            {MILEAGE_OPTIONS.map((m) => (
              <SelectItem key={m} value={String(m)}>
                ≤ {m.toLocaleString("ru-RU")} km
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterGroup>

      <FilterGroup title={t("region")}>
        <Select
          value={searchParams.get("region") ?? ANY}
          onValueChange={(v) => update({ region: v === ANY ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label={t("region")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            <SelectItem value={ANY}>{t("allRegions")}</SelectItem>
            {regions.map((r) => (
              <SelectItem key={r.code} value={r.code}>
                {regionLabel(r)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterGroup>

      <FilterGroup title={t("fuel")}>
        {checkboxList("fuel", FUEL_TYPES, (v) => tv(`fuelTypes.${v}` as never))}
      </FilterGroup>
      <FilterGroup title={t("transmission")}>
        {checkboxList("transmission", TRANSMISSIONS, (v) => tv(`transmissions.${v}` as never))}
      </FilterGroup>

      <FilterGroup title={t("body")}>
        <div className="flex flex-wrap gap-2">
          {BODY_TYPES.map((b) => {
            const active = csv(searchParams.get("body")).includes(b);
            return (
              <button
                key={b}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCsv("body", b)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "border-primary bg-primary text-white" : "border-border hover:border-primary/50",
                )}
              >
                {tv(`bodyTypes.${b}` as never)}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      <FilterGroup title={t("condition")}>
        {checkboxList("condition", CONDITIONS, (v) => tv(`conditions.${v}` as never))}
      </FilterGroup>
      <FilterGroup title={t("drive")}>
        {checkboxList("drive", DRIVE_TYPES, (v) => tv(`driveTypes.${v}` as never))}
      </FilterGroup>

      <FilterGroup title={t("color")}>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => {
            const active = csv(searchParams.get("color")).includes(c.code);
            return (
              <button
                key={c.code}
                type="button"
                title={tv(`colors.${c.code}` as never)}
                aria-label={tv(`colors.${c.code}` as never)}
                aria-pressed={active}
                onClick={() => toggleCsv("color", c.code)}
                className={cn(
                  "grid size-8 place-items-center rounded-full border border-black/10 ring-offset-2 transition-shadow",
                  active && "ring-2 ring-primary",
                )}
                style={{ background: c.hex }}
              >
                {active ? (
                  <Check
                    className={cn(
                      "size-4",
                      ["white", "beige", "yellow", "silver"].includes(c.code) ? "text-ink" : "text-white",
                    )}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      <FilterGroup title={t("seller")}>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {(["all", "private", "dealer"] as const).map((s) => {
            const current = searchParams.get("seller") ?? "all";
            return (
              <button
                key={s}
                type="button"
                aria-pressed={current === s}
                onClick={() => update({ seller: s === "all" ? null : s })}
                className={cn(
                  "rounded-md py-1.5 text-xs font-medium transition-colors",
                  current === s ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s === "all" ? t("sellerAll") : s === "private" ? t("sellerPrivate") : t("sellerDealer")}
              </button>
            );
          })}
        </div>
      </FilterGroup>

      <FilterGroup title={t("extras")}>
        <div className="space-y-2.5">
          {(["credit", "exchange", "customs"] as const).map((key) => (
            <div key={key} className="flex items-center gap-2">
              <Checkbox
                id={`${uid}-extra-${key}`}
                checked={searchParams.get(key) === "1"}
                onCheckedChange={(v) => update({ [key]: v ? "1" : null })}
              />
              <Label htmlFor={`${uid}-extra-${key}`} className="cursor-pointer text-sm font-normal">
                {t(key)}
              </Label>
            </div>
          ))}
        </div>
      </FilterGroup>

      <div className="sticky bottom-0 mt-2 flex gap-2 bg-gradient-to-t from-card via-card pt-3 pb-1">
        <Button type="button" variant="outline" className="flex-1" onClick={clear}>
          <RotateCcw className="size-4" />
          {t("clearAll")}
        </Button>
        {onApply ? (
          <Button type="button" className="flex-1" onClick={onApply}>
            {t("showResults")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
