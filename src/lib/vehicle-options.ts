import type {
  BodyType,
  DriveType,
  FuelType,
  PaintCondition,
  TransmissionType,
  VehicleCondition,
} from "@/lib/enums";

/** Option lists shared by forms, filters and the database enums. Labels live in messages/*.json. */
export const BODY_TYPES: BodyType[] = [
  "sedan",
  "hatchback",
  "liftback",
  "wagon",
  "suv",
  "crossover",
  "minivan",
  "pickup",
  "coupe",
  "convertible",
  "van",
];
export const FUEL_TYPES: FuelType[] = ["petrol", "gas", "petrol_gas", "diesel", "hybrid", "electric"];
export const TRANSMISSIONS: TransmissionType[] = ["automatic", "manual", "robot", "cvt"];
export const DRIVE_TYPES: DriveType[] = ["fwd", "rwd", "awd"];
export const CONDITIONS: VehicleCondition[] = ["used", "new", "damaged"];
export const PAINT_CONDITIONS: PaintCondition[] = [
  "original",
  "minor_touchups",
  "partially_painted",
  "fully_painted",
];

export const COLORS = [
  { code: "white", hex: "#F8FAFC" },
  { code: "black", hex: "#0B0B0C" },
  { code: "silver", hex: "#C0C6CF" },
  { code: "gray", hex: "#6B7280" },
  { code: "wet_asphalt", hex: "#3F454D" },
  { code: "blue", hex: "#2563EB" },
  { code: "dark_blue", hex: "#1E2A5A" },
  { code: "red", hex: "#DC2626" },
  { code: "burgundy", hex: "#7F1D1D" },
  { code: "green", hex: "#15803D" },
  { code: "beige", hex: "#D6C3A3" },
  { code: "brown", hex: "#78350F" },
  { code: "yellow", hex: "#FACC15" },
  { code: "orange", hex: "#F97316" },
  { code: "gold", hex: "#C9A227" },
  { code: "purple", hex: "#7E22CE" },
  { code: "other", hex: "#A1A1AA" },
] as const;
export type ColorCode = (typeof COLORS)[number]["code"];
export const COLOR_CODES = COLORS.map((c) => c.code) as [ColorCode, ...ColorCode[]];

export const FEATURES = [
  "abs",
  "airbags",
  "air_conditioning",
  "climate_control",
  "heated_seats",
  "ventilated_seats",
  "leather_seats",
  "sunroof",
  "panoramic_roof",
  "parking_sensors",
  "rear_camera",
  "camera_360",
  "navigation",
  "multimedia",
  "bluetooth",
  "cruise_control",
  "adaptive_cruise",
  "keyless_entry",
  "push_start",
  "remote_start",
  "alarm",
  "alloy_wheels",
  "led_headlights",
  "power_windows",
  "electric_mirrors",
  "lane_assist",
  "blind_spot",
  "tinted_windows",
] as const;
export type FeatureCode = (typeof FEATURES)[number];

export const MIN_YEAR = 1960;
export const currentYear = () => new Date().getFullYear();

export const SORT_OPTIONS = ["newest", "price_asc", "price_desc", "year_desc", "mileage_asc", "popular"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const PAGE_SIZE = 24;
