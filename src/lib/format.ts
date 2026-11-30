import type { Currency } from "@/db/schema";

const NBSP = " ";

/** Locale-independent digit grouping with non-breaking spaces (identical on server & client). */
export function groupDigits(value: number): string {
  const sign = value < 0 ? "-" : "";
  const [int, frac] = Math.abs(value).toString().split(".");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return sign + grouped + (frac ? `,${frac}` : "");
}

const SUM_LABEL: Record<string, string> = { uz: "so‘m", ru: "сум", en: "UZS" };

export function formatPrice(amount: number, currency: Currency, locale = "uz"): string {
  if (currency === "USD") return `$${groupDigits(Math.round(amount))}`;
  return `${groupDigits(Math.round(amount))}${NBSP}${SUM_LABEL[locale] ?? "UZS"}`;
}

/** Compact price for cards: 152 000 000 so‘m → "152 mln so‘m" */
export function formatCompactUzs(amount: number, locale = "uz"): string {
  const mln = { uz: "mln", ru: "млн", en: "M" }[locale] ?? "mln";
  if (amount >= 1_000_000) {
    const v = Math.round((amount / 1_000_000) * 10) / 10;
    return `${groupDigits(v)}${NBSP}${mln}${NBSP}${SUM_LABEL[locale] ?? "UZS"}`;
  }
  return formatPrice(amount, "UZS", locale);
}

export function toUsd(price: number, currency: Currency, rate: number): number {
  return currency === "USD" ? Math.round(price) : Math.round(price / rate);
}

export function toUzs(price: number, currency: Currency, rate: number): number {
  return currency === "UZS" ? Math.round(price) : Math.round(price * rate);
}

export function formatMileage(km: number, locale = "uz"): string {
  const unit = locale === "ru" ? "км" : "km";
  return `${groupDigits(km)}${NBSP}${unit}`;
}

export function formatEngine(volume: number | null | undefined, locale = "uz"): string | null {
  if (!volume) return null;
  const unit = locale === "ru" ? "л" : "L";
  return `${volume.toFixed(1)}${NBSP}${unit}`;
}

const INTL_LOCALE: Record<string, string> = { uz: "uz-Latn-UZ", ru: "ru-RU", en: "en-US" };

const UZ_MONTHS = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];

/** Uzbek dates are formatted manually: browser ICU data for "uz" is often missing. */
function formatDateUz(d: Date, opts?: Intl.DateTimeFormatOptions): string {
  // Wall-clock parts in Asia/Tashkent (UTC+5, no DST).
  const t = new Date(d.getTime() + 5 * 3600 * 1000);
  const day = t.getUTCDate();
  const month = UZ_MONTHS[t.getUTCMonth()]!;
  const showDay = !opts || opts.day !== undefined || !("day" in opts);
  const showYear = !opts || opts.year !== undefined || !("year" in opts);
  let out = showDay ? `${day}-${month}` : month;
  if (showYear) out += ` ${t.getUTCFullYear()}`;
  if (opts?.hour) {
    const hh = String(t.getUTCHours()).padStart(2, "0");
    const mm = String(t.getUTCMinutes()).padStart(2, "0");
    out += `, ${hh}:${mm}${opts.second ? `:${String(t.getUTCSeconds()).padStart(2, "0")}` : ""}`;
  }
  return out;
}

export function formatDate(date: Date | string, locale = "uz", opts?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (locale === "uz") return formatDateUz(d, opts);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale] ?? "uz-Latn-UZ", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Tashkent",
    ...opts,
  }).format(d);
}

/** Uzbek relative time (browsers ship little or no Uzbek ICU data for RelativeTimeFormat). */
function formatRelativeUz(diffSec: number, d: Date): string {
  const abs = Math.abs(diffSec);
  const past = diffSec <= 0;
  const suffix = past ? "oldin" : "keyin";
  if (abs < 60) return "hozirgina";
  if (abs < 3600) return `${Math.round(abs / 60)} daqiqa ${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)} soat ${suffix}`;
  const days = Math.round(abs / 86400);
  if (days === 1) return past ? "kecha" : "ertaga";
  if (days < 7) return `${days} kun ${suffix}`;
  return formatDate(d, "uz");
}

export function formatRelative(date: Date | string, locale = "uz", now: Date = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diffSec = Math.round((d.getTime() - now.getTime()) / 1000);
  if (locale === "uz") return formatRelativeUz(diffSec, d);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale] ?? "uz-Latn-UZ", { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diffSec / 86400), "day");
  return formatDate(d, locale);
}

export function maskVin(vin: string | null | undefined): string | null {
  if (!vin) return null;
  return `${vin.slice(0, 3)}${"•".repeat(8)}${vin.slice(-6)}`;
}
