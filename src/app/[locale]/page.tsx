import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";

import { HeroSearchSkeleton } from "@/components/home/hero-search";
import {
  BodyTypes,
  FeaturedVehicles,
  HeroSearchSection,
  LatestVehicles,
  PopularBrands,
  SellCta,
  StatsStrip,
  TrustSection,
} from "@/components/home/sections";
import { Reveal } from "@/components/motion/reveal";
import { VehicleGridSkeleton } from "@/components/vehicles/vehicle-card";
import type { AppLocale } from "@/i18n/routing";
import { alternatesFor } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return {
    title: { absolute: t("homeTitle") },
    description: t("homeDescription"),
    alternates: alternatesFor("/", locale),
  };
}

export default async function HomePage() {
  const t = await getTranslations("home");

  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink text-white">
        <Image
          src="/images/hero-car.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover object-[70%_60%] opacity-70"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/85 to-ink/20" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_20%,oklch(0.53_0.23_264/0.35),transparent_70%)]" />
        <div className="container-page pt-16 pb-14 sm:pt-24 sm:pb-20">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {t("heroBadge")}
            </span>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-5 max-w-3xl font-heading text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-6xl">
              {t("heroTitle")}{" "}
              <span className="bg-gradient-to-r from-brand-400 to-sky-300 bg-clip-text text-transparent">
                {t("heroTitleAccent")}
              </span>
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-5 max-w-xl text-lg text-white/70">{t("heroSubtitle")}</p>
          </Reveal>
          <Reveal delay={0.15} className="mt-9 max-w-5xl">
            <Suspense fallback={<HeroSearchSkeleton />}>
              <HeroSearchSection />
            </Suspense>
          </Reveal>
          <div className="mt-10 max-w-5xl">
            <Suspense fallback={<div className="h-[74px] rounded-2xl border border-white/10 bg-white/5" />}>
              <StatsStrip />
            </Suspense>
          </div>
        </div>
      </section>

      <div className="pt-8">
        <BodyTypes />
      </div>

      <Suspense
        fallback={
          <div className="container-page py-16">
            <div className="skeleton-shimmer h-48 rounded-2xl" />
          </div>
        }
      >
        <PopularBrands />
      </Suspense>

      <Suspense
        fallback={
          <div className="container-page py-16">
            <VehicleGridSkeleton count={4} />
          </div>
        }
      >
        <FeaturedVehicles />
      </Suspense>

      <Suspense
        fallback={
          <div className="container-page py-16">
            <VehicleGridSkeleton count={8} />
          </div>
        }
      >
        <LatestVehicles />
      </Suspense>

      <TrustSection />
      <SellCta />
    </>
  );
}
