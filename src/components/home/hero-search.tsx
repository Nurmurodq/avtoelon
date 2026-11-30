"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import type { CatalogBrand } from "@/modules/catalog/queries";

const ALL = "__all";

export function HeroSearch({ catalog }: { catalog: CatalogBrand[] }) {
  const t = useTranslations("home");
  const router = useRouter();
  const [brand, setBrand] = useState<string>(ALL);
  const [model, setModel] = useState<string>(ALL);
  const [priceMax, setPriceMax] = useState("");
  const [q, setQ] = useState("");

  const models = useMemo(() => catalog.find((b) => b.slug === brand)?.models ?? [], [catalog, brand]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (brand !== ALL) params.set("brand", brand);
    if (model !== ALL) params.set("model", model);
    if (priceMax) params.set("priceMax", priceMax.replace(/\D/g, ""));
    if (q.trim()) params.set("q", q.trim());
    router.push(`/avtomobillar${params.size ? `?${params}` : ""}`);
  }

  return (
    <form
      onSubmit={submit}
      role="search"
      className="glass grid gap-2 rounded-2xl p-2 shadow-2xl shadow-black/30 sm:grid-cols-2 lg:grid-cols-[1.1fr_1.1fr_0.9fr_auto]"
    >
      <Select
        value={brand}
        onValueChange={(v) => {
          setBrand(v);
          setModel(ALL);
        }}
      >
        <SelectTrigger aria-label={t("allBrands")} className="h-12 w-full border-0 bg-white text-ink">
          <SelectValue placeholder={t("allBrands")} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value={ALL}>{t("allBrands")}</SelectItem>
          {catalog.map((b) => (
            <SelectItem key={b.slug} value={b.slug}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={model} onValueChange={setModel} disabled={brand === ALL}>
        <SelectTrigger
          aria-label={t("allModels")}
          className="h-12 w-full border-0 bg-white text-ink disabled:opacity-80"
        >
          <SelectValue placeholder={t("allModels")} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value={ALL}>{t("allModels")}</SelectItem>
          {models.map((m) => (
            <SelectItem key={m.slug} value={m.slug}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        inputMode="numeric"
        value={priceMax}
        onChange={(e) => setPriceMax(e.target.value.replace(/[^\d]/g, ""))}
        placeholder={t("priceUpTo")}
        aria-label={t("priceUpTo")}
        className="h-12 border-0 bg-white text-ink"
      />
      <Button type="submit" size="lg" className="h-12 px-6 sm:col-span-2 lg:col-span-1">
        <Search className="size-4" />
        {t("searchCta")}
      </Button>
      <div className="relative sm:col-span-2 lg:col-span-4">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/50" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="h-11 border-white/10 bg-white/5 pl-9 text-white placeholder:text-white/50"
        />
      </div>
    </form>
  );
}

export function HeroSearchSkeleton() {
  return (
    <div className="glass grid gap-2 rounded-2xl p-2 sm:grid-cols-2 lg:grid-cols-[1.1fr_1.1fr_0.9fr_auto]">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg bg-white/15" />
      ))}
      <div className="h-11 animate-pulse rounded-lg bg-white/10 sm:col-span-2 lg:col-span-4" />
    </div>
  );
}
