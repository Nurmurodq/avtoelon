import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Inter, Manrope } from "next/font/google";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { MaintenanceBanner } from "@/components/layout/maintenance-banner";
import { Providers } from "@/components/providers";
import { routing, type AppLocale } from "@/i18n/routing";
import { OG_LOCALE, siteUrl } from "@/lib/seo";

import "../globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-manrope",
  display: "swap",
  weight: ["600", "700", "800"],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: "#0b0b0d",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "seo" });
  return {
    metadataBase: new URL(siteUrl),
    title: { default: t("homeTitle"), template: "%s | AutoSavdo" },
    description: t("homeDescription"),
    applicationName: "AutoSavdo",
    openGraph: {
      type: "website",
      siteName: "AutoSavdo",
      locale: OG_LOCALE[locale as AppLocale] ?? "uz_UZ",
      images: [{ url: "/images/og-default.jpg", width: 1200, height: 630, alt: "AutoSavdo" }],
    },
    twitter: { card: "summary_large_image" },
    icons: { icon: "/favicon.ico" },
    formatDetection: { telephone: false },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "common" });

  return (
    <html lang={locale} className={`${inter.variable} ${manrope.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>
          <Providers>
            <Suspense fallback={null}>
              <MaintenanceBanner />
            </Suspense>
            <Header />
            <main id="main" className="flex flex-1 flex-col">
              {children}
            </main>
            <Footer />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
