import { defineRouting } from "next-intl/routing";

export const locales = ["uz", "ru", "en"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "uz",
  // Uzbek lives at the root ("/avtomobillar"), other languages are prefixed ("/ru/avtomobillar").
  localePrefix: "as-needed",
  localeDetection: false,
});

export const localeLabels: Record<AppLocale, { short: string; name: string; intl: string }> = {
  uz: { short: "UZ", name: "O‘zbekcha", intl: "uz-Latn-UZ" },
  ru: { short: "RU", name: "Русский", intl: "ru-RU" },
  en: { short: "EN", name: "English", intl: "en-US" },
};
