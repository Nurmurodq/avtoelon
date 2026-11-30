import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";

import { routing, type AppLocale } from "./routing";

export default getRequestConfig(async ({ locale }) => {
  // An explicit locale (e.g. getTranslations({ locale })) wins; otherwise use the [locale] root param.
  const candidate = locale ?? (await rootLocale().catch(() => undefined));
  const resolved: AppLocale = hasLocale(routing.locales, candidate) ? candidate : routing.defaultLocale;
  return {
    locale: resolved,
    timeZone: "Asia/Tashkent",
    messages: (await import(`../../messages/${resolved}.json`)).default,
  };
});
