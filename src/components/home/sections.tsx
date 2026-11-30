import { ArrowRight, BadgeCheck, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";

import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { VehicleCard, VehicleGrid } from "@/components/vehicles/vehicle-card";
import { Link } from "@/i18n/navigation";
import { groupDigits } from "@/lib/format";
import { BODY_TYPES } from "@/lib/vehicle-options";
import { getBrandCounts, getCatalog, getRegions, regionName } from "@/modules/catalog/queries";
import { getPublicSettings } from "@/modules/settings/queries";
import { getFeaturedVehicles, getLatestVehicles, getPlatformCounters } from "@/modules/vehicles/queries";

import { HeroSearch } from "./hero-search";

export async function HeroSearchSection() {
  await connection();
  const catalog = await getCatalog();
  return <HeroSearch catalog={catalog} />;
}

export function SectionHeader({
  title,
  subtitle,
  href,
  cta,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="mb-7 flex items-end justify-between gap-4">
      <div>
        <h2 className="section-title">{title}</h2>
        {subtitle ? <p className="mt-1.5 text-muted-foreground">{subtitle}</p> : null}
      </div>
      {href && cta ? (
        <Button asChild variant="ghost" className="hidden shrink-0 text-primary hover:text-primary sm:inline-flex">
          <Link href={href}>
            {cta}
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

export async function StatsStrip() {
  await connection();
  const [t, counters] = await Promise.all([getTranslations("home"), getPlatformCounters()]);
  const items = [
    { value: counters.activeListings, label: t("statsListings") },
    { value: counters.dealers, label: t("statsDealers") },
    { value: counters.sellers, label: t("statsSellers") },
    { value: 14, label: t("statsRegions") },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-ink/60 px-5 py-4 backdrop-blur">
          <dt className="text-xs text-white/60">{item.label}</dt>
          <dd className="mt-1 font-heading text-2xl font-extrabold text-white">{groupDigits(item.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export async function PopularBrands() {
  await connection();
  const [t, catalog, counts] = await Promise.all([getTranslations("home"), getCatalog(), getBrandCounts()]);
  const brands = [...catalog]
    .map((b) => ({ ...b, count: counts[b.id] ?? 0 }))
    .sort((a, b) => Number(b.isPopular) - Number(a.isPopular) || b.count - a.count)
    .slice(0, 12);
  return (
    <section className="container-page py-16">
      <SectionHeader title={t("popularBrands")} subtitle={t("popularBrandsSubtitle")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {brands.map((brand, i) => (
          <Reveal key={brand.slug} delay={i * 0.03}>
            <Link
              href={`/avtomobillar?brand=${brand.slug}`}
              className="group flex h-full flex-col justify-between rounded-2xl border border-border/70 bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-ink to-ink/80 font-heading text-lg font-extrabold text-white group-hover:from-brand-600 group-hover:to-brand-700">
                {brand.name.slice(0, 1)}
              </span>
              <span className="mt-4 font-heading font-bold">{brand.name}</span>
              <span className="text-xs text-muted-foreground">{t("listingsCount", { count: brand.count })}</span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

async function getListingContext() {
  const [locale, settings, regions] = await Promise.all([getLocale(), getPublicSettings(), getRegions()]);
  const regionLabel = (code: string | null) =>
    regionName(
      regions.find((r) => r.code === code),
      locale,
    );
  return { locale, rate: settings.usdUzsRate, regionLabel };
}

export async function FeaturedVehicles() {
  await connection();
  const [t, tc, vehicles, ctx] = await Promise.all([
    getTranslations("home"),
    getTranslations("common"),
    getFeaturedVehicles(8),
    getListingContext(),
  ]);
  if (vehicles.length === 0) return null;
  return (
    <section className="bg-gradient-to-b from-amber-50/60 to-transparent py-16">
      <div className="container-page">
        <SectionHeader
          title={t("featuredTitle")}
          subtitle={t("featuredSubtitle")}
          href="/avtomobillar"
          cta={tc("seeAll")}
        />
        <VehicleGrid>
          {vehicles.map((v, i) => (
            <VehicleCard
              key={v.id}
              vehicle={v}
              rate={ctx.rate}
              locale={ctx.locale}
              priority={i < 2}
              regionLabel={ctx.regionLabel(v.regionCode)}
            />
          ))}
        </VehicleGrid>
      </div>
    </section>
  );
}

export async function LatestVehicles() {
  await connection();
  const [t, tc, vehicles, ctx] = await Promise.all([
    getTranslations("home"),
    getTranslations("common"),
    getLatestVehicles(12),
    getListingContext(),
  ]);
  return (
    <section className="container-page py-16">
      <SectionHeader
        title={t("latestTitle")}
        subtitle={t("latestSubtitle")}
        href="/avtomobillar?sort=newest"
        cta={tc("seeAll")}
      />
      <VehicleGrid>
        {vehicles.map((v) => (
          <VehicleCard
            key={v.id}
            vehicle={v}
            rate={ctx.rate}
            locale={ctx.locale}
            regionLabel={ctx.regionLabel(v.regionCode)}
          />
        ))}
      </VehicleGrid>
      <div className="mt-8 text-center sm:hidden">
        <Button asChild variant="outline">
          <Link href="/avtomobillar">{tc("seeAll")}</Link>
        </Button>
      </div>
    </section>
  );
}

export async function BodyTypes() {
  const [t, tv] = await Promise.all([getTranslations("home"), getTranslations("vehicle.bodyTypes")]);
  const featured = BODY_TYPES.filter((b) =>
    ["sedan", "crossover", "suv", "hatchback", "minivan", "coupe", "pickup", "wagon"].includes(b),
  );
  return (
    <section className="container-page pb-4">
      <h2 className="sr-only">{t("bodyTitle")}</h2>
      <div className="flex [scrollbar-width:none] gap-2 overflow-x-auto pb-2">
        {featured.map((b) => (
          <Link
            key={b}
            href={`/avtomobillar?body=${b}`}
            className="shrink-0 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
          >
            {tv(b)}
          </Link>
        ))}
      </div>
    </section>
  );
}

export async function TrustSection() {
  const t = await getTranslations("home");
  const items = [
    { icon: ShieldCheck, title: t("trustModeration"), text: t("trustModerationText") },
    { icon: BadgeCheck, title: t("trustDealers"), text: t("trustDealersText") },
    { icon: Lock, title: t("trustPrivacy"), text: t("trustPrivacyText") },
    { icon: CreditCard, title: t("trustPayments"), text: t("trustPaymentsText") },
  ];
  const tips = [t("safetyTip1"), t("safetyTip2"), t("safetyTip3"), t("safetyTip4")];
  return (
    <section className="hero-gradient relative overflow-hidden py-20 text-white">
      <div className="container-page">
        <div className="max-w-2xl">
          <h2 className="section-title text-white">{t("trustTitle")}</h2>
          <p className="mt-2 text-white/70">{t("trustSubtitle")}</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.06}>
              <div className="glass h-full rounded-2xl p-6">
                <span className="grid size-11 place-items-center rounded-xl bg-brand-600/90 shadow-lg shadow-brand-600/30">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-5 font-heading text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <h3 className="font-heading font-bold">{t("safetyTitle")}</h3>
          <ul className="mt-4 grid gap-3 text-sm text-white/75 sm:grid-cols-2">
            {tips.map((tip) => (
              <li key={tip} className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export async function SellCta() {
  const t = await getTranslations("home");
  return (
    <section className="container-page py-16">
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Reveal>
          <div className="relative h-full overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 p-8 text-white sm:p-10">
            <div className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-white/10 blur-2xl" />
            <h2 className="max-w-md font-heading text-3xl font-extrabold tracking-tight">{t("ctaTitle")}</h2>
            <p className="mt-3 max-w-md text-white/80">{t("ctaSubtitle")}</p>
            <Button asChild variant="light" size="lg" className="mt-8">
              <Link href="/sotish">
                {t("ctaButton")}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </Reveal>
        <Reveal delay={0.08}>
          <div className="flex h-full flex-col rounded-3xl border border-border bg-card p-8">
            <span className="grid size-11 place-items-center rounded-xl bg-ink text-white">
              <BadgeCheck className="size-5" />
            </span>
            <h2 className="mt-5 font-heading text-xl font-bold">{t("dealerCtaTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("dealerCtaText")}</p>
            <Button asChild variant="outline" className="mt-auto w-fit">
              <Link href="/kabinet/diler">
                {t("dealerCtaButton")}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
