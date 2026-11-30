import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { integrations } from "@/env";
import type { AppLocale } from "@/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]/kirish">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return { title: t("loginTitle"), robots: { index: false } };
}

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/[locale]/kirish">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return <LoginForm next={next} phoneEnabled={integrations.phoneAuth} />;
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/kirish">) {
  const t = await getTranslations("auth");
  const th = await getTranslations("home");
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <Image
          src="/images/hero-car.webp"
          alt=""
          fill
          sizes="50vw"
          className="object-cover object-[65%_center] opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <ShieldCheck className="size-8 text-brand-400" />
          <p className="mt-4 max-w-md font-heading text-3xl font-extrabold tracking-tight">{th("trustPrivacy")}</p>
          <p className="mt-2 max-w-md text-white/70">{th("trustPrivacyText")}</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">{t("title")}</h1>
          <p className="mt-2 text-muted-foreground">{t("subtitle")}</p>
          <div className="mt-8">
            <Suspense fallback={<div className="skeleton-shimmer h-64 rounded-2xl" />}>
              <LoginFormWithParams searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="mt-8 text-xs leading-relaxed text-muted-foreground">{t("terms")}</p>
        </div>
      </div>
    </div>
  );
}
