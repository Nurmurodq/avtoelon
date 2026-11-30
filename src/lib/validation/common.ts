import { z } from "zod";

import { normalizeUzPhone } from "@/lib/phone";

/** Messages are i18n keys resolved by the UI under `validation.*`. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "too_long" })
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const requiredText = (min: number, max: number) =>
  z.string().trim().min(min, { message: "too_short" }).max(max, { message: "too_long" });

export const uzPhone = z
  .string({ message: "required" })
  .trim()
  .min(1, { message: "required" })
  .transform((v, ctx) => {
    const n = normalizeUzPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }
    return n;
  });

export const uuid = z.string().uuid({ message: "invalid" });

export const optionalUrl = z
  .string()
  .trim()
  .max(200, { message: "too_long" })
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+$/.test(v), { message: "invalid_url" });

export const telegramHandle = z
  .string()
  .trim()
  .max(33, { message: "too_long" })
  .optional()
  .nullable()
  .transform((v) => (v ? v.replace(/^@/, "") : null))
  .refine((v) => v === null || /^[a-zA-Z0-9_]{4,32}$/.test(v), { message: "invalid_telegram" });

/** Detects phone numbers, links and messenger handles in free text (spam / off-platform deals). */
export function containsContactInfo(text: string): boolean {
  const compact = text.replace(/[\s\-().]/g, "");
  return (
    /(\+?998)?\d{9}/.test(compact) ||
    /https?:\/\//i.test(text) ||
    /t\.me\//i.test(text) ||
    /(^|\s)@[a-z0-9_]{4,}/i.test(text)
  );
}
