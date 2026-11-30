import type { Metadata } from "next";

import { publicEnv } from "@/env";
import { routing, type AppLocale } from "@/i18n/routing";

export const siteUrl = publicEnv.siteUrl.replace(/\/$/, "");

/** Locale-aware absolute URL ("uz" has no prefix). */
export function localizedUrl(path: string, locale: string = routing.defaultLocale): string {
  const clean = path === "/" ? "" : path;
  return locale === routing.defaultLocale ? `${siteUrl}${clean || "/"}` : `${siteUrl}/${locale}${clean}`;
}

/** Canonical + hreflang alternates for a path. */
export function alternatesFor(path: string, locale: string): Metadata["alternates"] {
  return {
    canonical: localizedUrl(path, locale),
    languages: {
      ...Object.fromEntries(
        routing.locales.map((l) => [l === "uz" ? "uz-UZ" : l === "ru" ? "ru-RU" : "en", localizedUrl(path, l)]),
      ),
      "x-default": localizedUrl(path, routing.defaultLocale),
    },
  };
}

export const OG_LOCALE: Record<AppLocale, string> = { uz: "uz_UZ", ru: "ru_RU", en: "en_US" };
