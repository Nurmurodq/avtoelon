import { z } from "zod";

import { CURRENCIES } from "@/lib/enums";
import {
  BODY_TYPES,
  COLOR_CODES,
  CONDITIONS,
  DRIVE_TYPES,
  FEATURES,
  FUEL_TYPES,
  MIN_YEAR,
  PAINT_CONDITIONS,
  SORT_OPTIONS,
  TRANSMISSIONS,
} from "@/lib/vehicle-options";

import { optionalText, uzPhone } from "./common";

const maxYear = () => new Date().getFullYear() + 1;

const intField = (min: number, max: number) =>
  z.coerce
    .number({ message: "required" })
    .int({ message: "invalid" })
    .min(min, { message: "too_small" })
    .max(max, { message: "too_large" });

const optionalNumber = (min: number, max: number, int = true) =>
  z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number()])
    .transform((v) => (v === "" || v === null || v === undefined || Number.isNaN(v) ? null : Number(v)))
    .refine((v) => v === null || (v >= min && v <= max), { message: "out_of_range" })
    .refine((v) => v === null || !int || Number.isInteger(v), { message: "invalid" });

/* Step 1 — basics */
export const vehicleBasicsSchema = z.object({
  brandId: intField(1, 1_000_000),
  modelId: intField(1, 1_000_000),
  year: z.coerce
    .number({ message: "required" })
    .int()
    .min(MIN_YEAR, { message: "too_small" })
    .refine((v) => v <= maxYear(), { message: "too_large" }),
  trim: optionalText(60),
  bodyType: z.enum(BODY_TYPES, { message: "required" }),
  condition: z.enum(CONDITIONS, { message: "required" }),
});

/* Step 2 — technical specification */
export const vehicleSpecsSchema = z.object({
  fuelType: z.enum(FUEL_TYPES, { message: "required" }),
  transmission: z.enum(TRANSMISSIONS, { message: "required" }),
  driveType: z.enum(DRIVE_TYPES, { message: "required" }),
  engineVolume: optionalNumber(0.1, 12, false),
  powerHp: optionalNumber(1, 2500),
  mileageKm: intField(0, 3_000_000),
  color: z.enum(COLOR_CODES, { message: "required" }),
  paintCondition: z.enum(PAINT_CONDITIONS, { message: "required" }),
  ownersCount: optionalNumber(0, 30),
  vin: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[A-HJ-NPR-Z0-9]{17}$/.test(v), { message: "invalid_vin" }),
  customsCleared: z.boolean(),
  features: z.array(z.enum(FEATURES)).max(FEATURES.length).default([]),
});

/* Step 4 — price, description & contacts */
export const vehiclePricingSchema = z.object({
  price: z.coerce
    .number({ message: "required" })
    .int({ message: "invalid" })
    .positive({ message: "required" })
    .max(1_000_000_000_000, { message: "too_large" }),
  currency: z.enum(CURRENCIES),
  isNegotiable: z.boolean(),
  exchangePossible: z.boolean(),
  creditAvailable: z.boolean(),
  description: optionalText(4000),
  regionCode: z.string({ message: "required" }).min(2, { message: "required" }).max(40),
  city: optionalText(60),
  contactPhone: uzPhone,
  showPhone: z.boolean(),
  asDealership: z.boolean().default(false),
});

export const vehicleFullSchema = vehicleBasicsSchema.extend(vehicleSpecsSchema.shape).extend(vehiclePricingSchema.shape);

export type VehicleBasicsInput = z.input<typeof vehicleBasicsSchema>;
export type VehicleBasics = z.output<typeof vehicleBasicsSchema>;
export type VehicleSpecsInput = z.input<typeof vehicleSpecsSchema>;
export type VehicleSpecs = z.output<typeof vehicleSpecsSchema>;
export type VehiclePricingInput = z.input<typeof vehiclePricingSchema>;
export type VehiclePricing = z.output<typeof vehiclePricingSchema>;
export type VehicleFull = z.output<typeof vehicleFullSchema>;

export const saveDraftSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("basics"), vehicleId: z.string().uuid().nullable(), data: vehicleBasicsSchema }),
  z.object({ step: z.literal("specs"), vehicleId: z.string().uuid(), data: vehicleSpecsSchema }),
  z.object({ step: z.literal("pricing"), vehicleId: z.string().uuid(), data: vehiclePricingSchema }),
]);

/* Marketplace search / filter params (from URL search params) */
const csvEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const list = (Array.isArray(v) ? v : v ? v.split(",") : []).map((s) => s.trim()).filter(Boolean);
      return list.filter((s): s is T[number] => (values as readonly string[]).includes(s));
    });

const optionalPositiveInt = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === "") return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
  });

const singleString = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined);

export const searchParamsSchema = z.object({
  q: singleString.transform((v) => v?.slice(0, 100)),
  brand: singleString,
  model: singleString,
  region: singleString,
  priceMin: optionalPositiveInt,
  priceMax: optionalPositiveInt,
  yearMin: optionalPositiveInt,
  yearMax: optionalPositiveInt,
  mileageMax: optionalPositiveInt,
  fuel: csvEnum(FUEL_TYPES as unknown as readonly [string, ...string[]]),
  transmission: csvEnum(TRANSMISSIONS as unknown as readonly [string, ...string[]]),
  body: csvEnum(BODY_TYPES as unknown as readonly [string, ...string[]]),
  condition: csvEnum(CONDITIONS as unknown as readonly [string, ...string[]]),
  drive: csvEnum(DRIVE_TYPES as unknown as readonly [string, ...string[]]),
  color: csvEnum(COLOR_CODES as unknown as readonly [string, ...string[]]),
  seller: z
    .enum(["private", "dealer"])
    .optional()
    .catch(undefined),
  dealer: singleString,
  credit: z.literal("1").optional().catch(undefined),
  exchange: z.literal("1").optional().catch(undefined),
  customs: z.literal("1").optional().catch(undefined),
  sort: z.enum(SORT_OPTIONS).optional().catch(undefined),
  page: optionalPositiveInt.transform((v) => (v && v > 0 ? Math.min(v, 500) : 1)),
});

export type SearchParams = z.output<typeof searchParamsSchema>;
