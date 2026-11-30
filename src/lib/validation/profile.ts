import { z } from "zod";

import { routing } from "@/i18n/routing";

import { optionalText, optionalUrl, requiredText, telegramHandle, uzPhone } from "./common";

export const profileSchema = z.object({
  fullName: requiredText(2, 80),
  bio: optionalText(500),
  telegram: telegramHandle,
  regionCode: z
    .string()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => v || null),
  city: optionalText(60),
  locale: z.enum(routing.locales),
  emailNotifications: z.boolean(),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const dealershipSchema = z.object({
  name: requiredText(2, 80),
  legalName: optionalText(120),
  tin: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => v || null)
    .refine((v) => v === null || /^\d{9}$/.test(v), { message: "invalid_tin" }),
  description: optionalText(3000),
  phone: uzPhone,
  email: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => v || null)
    .refine((v) => v === null || z.string().email().safeParse(v).success, { message: "invalid_email" }),
  website: optionalUrl,
  telegram: telegramHandle,
  regionCode: z.string({ message: "required" }).min(2, { message: "required" }),
  city: optionalText(60),
  address: optionalText(200),
  workingHours: optionalText(120),
  website_hp: z.string().optional(),
});
export type DealershipInput = z.input<typeof dealershipSchema>;
