/**
 * Demo data seed for local development, previews and E2E tests.
 *
 *   pnpm db:seed
 *
 * Creates demo users (admin, moderator, dealer, sellers, buyer), a verified
 * dealership, ~30 realistic listings with real photos (Unsplash License),
 * promotions, a conversation, favorites, a report and statistics.
 * Idempotent: re-running removes the previous demo listings first.
 * NEVER run against production.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

import { processVehicleImage } from "../src/modules/vehicles/images";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides variables directly
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const DATABASE_URL = process.env.DATABASE_URL!;
if (!SUPABASE_URL || !SERVICE_KEY || !DATABASE_URL) throw new Error("Missing Supabase / database env vars");
if (/supabase\.co/.test(SUPABASE_URL) && process.env.ALLOW_REMOTE_SEED !== "1") {
  throw new Error("Refusing to seed a hosted Supabase project. Set ALLOW_REMOTE_SEED=1 for staging only.");
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const sql = postgres(DATABASE_URL, { prepare: false, max: 4 });
const CACHE_DIR = path.join(process.cwd(), ".seed-cache");
const DEMO_PASSWORD = "AutoSavdo2026!";

type DemoUser = {
  key: string;
  phone: string;
  email: string;
  fullName: string;
  role?: "admin" | "moderator";
  city: string;
  region: string;
};

export const DEMO_USERS: DemoUser[] = [
  {
    key: "admin",
    phone: "+998901234567",
    email: "admin@autosavdo.local",
    fullName: "Aziz Karimov",
    role: "admin",
    city: "Toshkent",
    region: "tashkent-city",
  },
  {
    key: "moderator",
    phone: "+998935550011",
    email: "moderator@autosavdo.local",
    fullName: "Gulnora Saidova",
    role: "moderator",
    city: "Toshkent",
    region: "tashkent-city",
  },
  {
    key: "dealer",
    phone: "+998901112233",
    email: "dealer@autosavdo.local",
    fullName: "Rustam Aliyev",
    city: "Toshkent",
    region: "tashkent-city",
  },
  {
    key: "dilshod",
    phone: "+998977001122",
    email: "dilshod@autosavdo.local",
    fullName: "Dilshod Tursunov",
    city: "Samarqand",
    region: "samarkand",
  },
  {
    key: "malika",
    phone: "+998998887766",
    email: "malika@autosavdo.local",
    fullName: "Malika Rahimova",
    city: "Toshkent",
    region: "tashkent-city",
  },
  {
    key: "jasur",
    phone: "+998950001234",
    email: "jasur@autosavdo.local",
    fullName: "Jasur Ergashev",
    city: "Farg‘ona",
    region: "fergana",
  },
  {
    key: "nodira",
    phone: "+998913334455",
    email: "nodira@autosavdo.local",
    fullName: "Nodira Yusupova",
    city: "Buxoro",
    region: "bukhara",
  },
  {
    key: "buyer",
    phone: "+998907654321",
    email: "buyer@autosavdo.local",
    fullName: "Sardor Nazarov",
    city: "Toshkent",
    region: "tashkent-city",
  },
];

type Listing = {
  owner: string;
  dealer?: boolean;
  brand: string;
  model: string;
  year: number;
  trim?: string;
  body: string;
  fuel: string;
  transmission: string;
  drive: string;
  engine: number | null;
  power: number | null;
  mileage: number;
  color: string;
  paint: string;
  owners: number | null;
  price: number;
  currency: "USD" | "UZS";
  region: string;
  city: string;
  photo: string;
  features: string[];
  description: string;
  status?: "active" | "pending" | "rejected" | "draft";
  promo?: ("featured" | "top" | "urgent")[];
  credit?: boolean;
  exchange?: boolean;
  negotiable?: boolean;
  condition?: "new" | "used";
  vin?: string;
};

const P = (id: string) => `photo-${id}`;

const LISTINGS: Listing[] = [
  {
    owner: "malika",
    brand: "toyota",
    model: "corolla",
    year: 2021,
    trim: "1.6 CVT Prestige",
    body: "sedan",
    fuel: "petrol",
    transmission: "cvt",
    drive: "fwd",
    engine: 1.6,
    power: 122,
    mileage: 45000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 19500,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1638618164682-12b986ec2a75"),
    features: ["abs", "airbags", "climate_control", "rear_camera", "bluetooth", "cruise_control", "led_headlights"],
    description:
      "Mashina ideal holatda, bitta egasidan. Kraska toza, urilmagan. Barcha servis xizmatlari rasmiy dilerda qilingan. Salon toza, chekilmagan.",
    promo: ["featured"],
    negotiable: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "toyota",
    model: "camry",
    year: 2022,
    trim: "2.5 Hybrid XLE",
    body: "sedan",
    fuel: "hybrid",
    transmission: "automatic",
    drive: "fwd",
    engine: 2.5,
    power: 218,
    mileage: 21000,
    color: "wet_asphalt",
    paint: "original",
    owners: 1,
    price: 31000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1621007947382-bb3c3994e3fb"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "navigation",
      "rear_camera",
      "adaptive_cruise",
      "keyless_entry",
      "push_start",
      "lane_assist",
      "blind_spot",
    ],
    description:
      "Rasmiy kafolat bilan. To‘liq servis tarixi. Kredit va bo‘lib to‘lash imkoniyati mavjud. Trade-in qabul qilamiz.",
    promo: ["featured", "top"],
    credit: true,
    exchange: true,
  },
  {
    owner: "dilshod",
    brand: "toyota",
    model: "rav4",
    year: 2020,
    trim: "2.0 AWD Comfort",
    body: "crossover",
    fuel: "petrol",
    transmission: "cvt",
    drive: "awd",
    engine: 2.0,
    power: 149,
    mileage: 68000,
    color: "silver",
    paint: "minor_touchups",
    owners: 2,
    price: 28500,
    currency: "USD",
    region: "samarkand",
    city: "Samarqand",
    photo: P("1617469767053-d3b523a0b982"),
    features: ["abs", "airbags", "climate_control", "parking_sensors", "rear_camera", "multimedia", "alloy_wheels"],
    description:
      "To‘liq privod, yo‘lda o‘zini juda yaxshi tutadi. Old bamper kraska qilingan (mayda tirnalish). Motor va korobka a’lo holatda.",
    promo: ["urgent"],
    exchange: true,
  },
  {
    owner: "jasur",
    brand: "hyundai",
    model: "accent",
    year: 2019,
    trim: "1.6 AT",
    body: "sedan",
    fuel: "petrol_gas",
    transmission: "automatic",
    drive: "fwd",
    engine: 1.6,
    power: 123,
    mileage: 98000,
    color: "black",
    paint: "original",
    owners: 2,
    price: 12800,
    currency: "USD",
    region: "fergana",
    city: "Farg‘ona",
    photo: P("1619767886558-efdc259cde1a"),
    features: ["abs", "airbags", "air_conditioning", "power_windows", "bluetooth", "alarm"],
    description:
      "Metan o‘rnatilgan (sertifikat bor). Yoqilg‘i sarfi juda kam. Hujjatlari joyida, ishonchnoma emas — to‘g‘ridan-to‘g‘ri sotuv.",
    negotiable: true,
  },
  {
    owner: "malika",
    brand: "tesla",
    model: "model-3",
    year: 2021,
    trim: "Standard Range Plus",
    body: "sedan",
    fuel: "electric",
    transmission: "automatic",
    drive: "rwd",
    engine: null,
    power: 283,
    mileage: 39000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 27000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1560958089-b8a1929cea89"),
    features: [
      "airbags",
      "climate_control",
      "heated_seats",
      "panoramic_roof",
      "navigation",
      "rear_camera",
      "camera_360",
      "keyless_entry",
      "adaptive_cruise",
      "lane_assist",
    ],
    description: "Batareya holati 94%. Avtopilot ishlaydi. Uyda quvvatlash qurilmasi sovg‘a. Rastamojka qilingan.",
    promo: ["top"],
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "tesla",
    model: "model-3",
    year: 2022,
    trim: "Long Range AWD",
    body: "sedan",
    fuel: "electric",
    transmission: "automatic",
    drive: "awd",
    engine: null,
    power: 440,
    mileage: 18000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 30500,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1606016159991-dfe4f2746ad5"),
    features: [
      "airbags",
      "climate_control",
      "heated_seats",
      "panoramic_roof",
      "navigation",
      "camera_360",
      "keyless_entry",
      "adaptive_cruise",
      "lane_assist",
      "blind_spot",
    ],
    description:
      "Long Range — bir quvvatlashda 550 km gacha. Dilerdan kafolat 6 oy. Kredit 30% boshlang‘ich to‘lov bilan.",
    credit: true,
  },
  {
    owner: "nodira",
    brand: "tesla",
    model: "model-s",
    year: 2018,
    trim: "75D",
    body: "liftback",
    fuel: "electric",
    transmission: "automatic",
    drive: "awd",
    engine: null,
    power: 333,
    mileage: 87000,
    color: "black",
    paint: "partially_painted",
    owners: 3,
    price: 38000,
    currency: "USD",
    region: "bukhara",
    city: "Buxoro",
    photo: P("1620891549027-942fdc95d3f5"),
    features: [
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "panoramic_roof",
      "navigation",
      "rear_camera",
      "keyless_entry",
      "adaptive_cruise",
    ],
    description: "Premium salon, katta ekran. Batareya 88%. Ayirboshlash variantlari ko‘rib chiqiladi.",
    exchange: true,
    negotiable: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "audi",
    model: "q5",
    year: 2019,
    trim: "45 TFSI quattro",
    body: "crossover",
    fuel: "petrol",
    transmission: "robot",
    drive: "awd",
    engine: 2.0,
    power: 249,
    mileage: 59000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 34000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1517524008697-84bbe3c3fd98"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "navigation",
      "parking_sensors",
      "rear_camera",
      "led_headlights",
      "keyless_entry",
      "push_start",
    ],
    description: "Quattro to‘liq privod. Germaniyadan keltirilgan, rasmiy hujjatlar. Diler kafolati.",
    credit: true,
    promo: ["featured"],
  },
  {
    owner: "dilshod",
    brand: "audi",
    model: "a6",
    year: 2020,
    trim: "55 TFSI quattro S line",
    body: "wagon",
    fuel: "petrol",
    transmission: "robot",
    drive: "awd",
    engine: 3.0,
    power: 340,
    mileage: 52000,
    color: "black",
    paint: "original",
    owners: 1,
    price: 36500,
    currency: "USD",
    region: "samarkand",
    city: "Samarqand",
    photo: P("1606664515524-ed2f786a0bd6"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "navigation",
      "camera_360",
      "adaptive_cruise",
      "led_headlights",
      "panoramic_roof",
    ],
    description: "S line paketi, Matrix LED faralar. Barcha opsiyalar ishlaydi. Urilmagan, kraska toza.",
  },
  {
    owner: "malika",
    brand: "audi",
    model: "a6",
    year: 2021,
    trim: "45 TFSI",
    body: "liftback",
    fuel: "petrol",
    transmission: "robot",
    drive: "fwd",
    engine: 2.0,
    power: 245,
    mileage: 33000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 41000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1616422285623-13ff0162193c"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "navigation",
      "rear_camera",
      "led_headlights",
      "keyless_entry",
    ],
    description: "Sportback kuzov, juda chiroyli. Garajda saqlangan. Servis kitobi bor.",
    negotiable: true,
  },
  {
    owner: "jasur",
    brand: "bmw",
    model: "5-series",
    year: 2017,
    trim: "530i xDrive",
    body: "sedan",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 2.0,
    power: 252,
    mileage: 112000,
    color: "dark_blue",
    paint: "partially_painted",
    owners: 3,
    price: 29000,
    currency: "USD",
    region: "fergana",
    city: "Qo‘qon",
    photo: P("1546614042-7df3c24c9e5d"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "navigation",
      "parking_sensors",
      "rear_camera",
      "cruise_control",
    ],
    description:
      "G30 kuzov. Motor to‘liq servisdan chiqqan. Chap eshiklar kraska qilingan. Haqiqiy xaridorga chegirma.",
    exchange: true,
    negotiable: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "bmw",
    model: "5-series",
    year: 2020,
    trim: "M5 Competition",
    body: "sedan",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 4.4,
    power: 625,
    mileage: 26000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 82000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1555215695-3004980ad54e"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "navigation",
      "camera_360",
      "adaptive_cruise",
      "led_headlights",
      "keyless_entry",
      "push_start",
    ],
    description: "M5 Competition — 625 ot kuchi. Karbon paket, Bowers & Wilkins audio. Ideal holat.",
    promo: ["featured", "top"],
    credit: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "mercedes-benz",
    model: "gle",
    year: 2020,
    trim: "450 4MATIC Coupe",
    body: "suv",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 3.0,
    power: 367,
    mileage: 41000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 69000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1590362891991-f776e747a588"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "panoramic_roof",
      "navigation",
      "camera_360",
      "adaptive_cruise",
      "lane_assist",
      "blind_spot",
      "keyless_entry",
    ],
    description: "AMG Line paket, havo podveskasi. Rasmiy diler servisida xizmat ko‘rsatilgan.",
    promo: ["featured"],
    credit: true,
    exchange: true,
  },
  {
    owner: "nodira",
    brand: "mercedes-benz",
    model: "e-class",
    year: 2016,
    trim: "E200",
    body: "sedan",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 2.0,
    power: 184,
    mileage: 134000,
    color: "black",
    paint: "minor_touchups",
    owners: 2,
    price: 24500,
    currency: "USD",
    region: "bukhara",
    city: "Buxoro",
    photo: P("1485291571150-772bcfc10da5"),
    features: ["abs", "airbags", "climate_control", "leather_seats", "navigation", "parking_sensors", "cruise_control"],
    description: "Klassik Mersedes sifati. Motor va korobka muammosiz. Shaharda ehtiyotkorlik bilan ishlatilgan.",
  },
  {
    owner: "jasur",
    brand: "volkswagen",
    model: "polo",
    year: 2018,
    trim: "1.6 MPI",
    body: "hatchback",
    fuel: "petrol",
    transmission: "manual",
    drive: "fwd",
    engine: 1.6,
    power: 110,
    mileage: 76000,
    color: "blue",
    paint: "original",
    owners: 1,
    price: 10500,
    currency: "USD",
    region: "fergana",
    city: "Farg‘ona",
    photo: P("1541899481282-d53bffe3c35d"),
    features: ["abs", "airbags", "air_conditioning", "power_windows", "electric_mirrors"],
    description: "Tejamkor va ishonchli. Birinchi mashina uchun ideal variant. Yangi shinalar.",
  },
  {
    owner: "malika",
    brand: "nissan",
    model: "juke",
    year: 2021,
    trim: "1.0 DIG-T Tekna",
    body: "crossover",
    fuel: "petrol",
    transmission: "robot",
    drive: "fwd",
    engine: 1.0,
    power: 117,
    mileage: 29000,
    color: "gray",
    paint: "original",
    owners: 1,
    price: 18000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1609521263047-f8f205293f24"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "rear_camera",
      "camera_360",
      "navigation",
      "keyless_entry",
      "led_headlights",
    ],
    description: "Yangi avlod Juke, zamonaviy dizayn. Kafolat muddati tugamagan.",
  },
  {
    owner: "dilshod",
    brand: "chevrolet",
    model: "camaro",
    year: 2018,
    trim: "2SS 6.2 V8",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 6.2,
    power: 455,
    mileage: 48000,
    color: "blue",
    paint: "original",
    owners: 2,
    price: 26000,
    currency: "USD",
    region: "samarkand",
    city: "Samarqand",
    photo: P("1552519507-da3b142c6e3d"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "rear_camera",
      "multimedia",
      "led_headlights",
    ],
    description: "V8 dvigatel, ajoyib ovoz. Samarqandda yagona. Faqat jiddiy xaridorlar.",
    negotiable: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "chevrolet",
    model: "camaro",
    year: 2019,
    trim: "ZL1 6.2 Supercharged",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 6.2,
    power: 650,
    mileage: 15000,
    color: "silver",
    paint: "original",
    owners: 1,
    price: 46000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1492144534655-ae79c964c9d7"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "navigation",
      "rear_camera",
      "keyless_entry",
      "push_start",
    ],
    description: "ZL1 — 650 ot kuchi. Trek uchun tayyor. Kolleksiya holatida.",
    credit: true,
  },
  {
    owner: "jasur",
    brand: "ford",
    model: "mustang",
    year: 2019,
    trim: "GT 5.0 V8",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 5.0,
    power: 460,
    mileage: 36000,
    color: "wet_asphalt",
    paint: "original",
    owners: 1,
    price: 30000,
    currency: "USD",
    region: "fergana",
    city: "Farg‘ona",
    photo: P("1494976388531-d1058494cdd8"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "rear_camera",
      "navigation",
      "led_headlights",
      "keyless_entry",
    ],
    description: "Mustang GT, Performance paket. Muntazam servis. Ayirboshlash mumkin.",
    exchange: true,
    promo: ["urgent"],
  },
  {
    owner: "nodira",
    brand: "ford",
    model: "mustang",
    year: 2014,
    trim: "3.7 V6",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 3.7,
    power: 305,
    mileage: 121000,
    color: "black",
    paint: "fully_painted",
    owners: 3,
    price: 15500,
    currency: "USD",
    region: "bukhara",
    city: "Buxoro",
    photo: P("1494905998402-395d579af36f"),
    features: ["abs", "airbags", "air_conditioning", "multimedia", "alloy_wheels"],
    description: "To‘liq qayta bo‘yalgan (qora mat). Motor yaxshi. Narxi kelishiladi.",
    negotiable: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "ford",
    model: "mustang",
    year: 1971,
    trim: "Mach 1 351",
    body: "coupe",
    fuel: "petrol",
    transmission: "manual",
    drive: "rwd",
    engine: 5.8,
    power: 285,
    mileage: 89000,
    color: "red",
    paint: "fully_painted",
    owners: null,
    price: 52000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1584345604476-8ec5e12e42dd"),
    features: ["alloy_wheels"],
    description: "Klassik Mustang Mach 1 (1971). To‘liq restavratsiyadan chiqqan. Kolleksionerlar uchun noyob nusxa.",
  },
  {
    owner: "dilshod",
    brand: "ford",
    model: "expedition",
    year: 2019,
    trim: "3.5 EcoBoost Limited",
    body: "suv",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 3.5,
    power: 375,
    mileage: 72000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 41000,
    currency: "USD",
    region: "samarkand",
    city: "Samarqand",
    photo: P("1533473359331-0135ef1b58bf"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "panoramic_roof",
      "navigation",
      "camera_360",
      "keyless_entry",
    ],
    description: "8 o‘rindiqli katta oilaviy avtomobil. Uzoq safarlar uchun ideal.",
  },
  {
    owner: "malika",
    brand: "ford",
    model: "explorer",
    year: 2017,
    trim: "3.5 XLT",
    body: "suv",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 3.5,
    power: 290,
    mileage: 104000,
    color: "white",
    paint: "minor_touchups",
    owners: 2,
    price: 21000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1606611013016-969c19ba27bb"),
    features: ["abs", "airbags", "climate_control", "rear_camera", "parking_sensors", "multimedia"],
    description: "Ishonchli yo‘ltanlamas. 7 o‘rindiq. Hujjatlar tayyor.",
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "land-rover",
    model: "range-rover-sport",
    year: 2018,
    trim: "3.0 SDV6 HSE",
    body: "suv",
    fuel: "diesel",
    transmission: "automatic",
    drive: "awd",
    engine: 3.0,
    power: 306,
    mileage: 83000,
    color: "black",
    paint: "original",
    owners: 2,
    price: 48000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1563720223185-11003d516935"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "panoramic_roof",
      "navigation",
      "camera_360",
      "adaptive_cruise",
      "keyless_entry",
    ],
    description: "Pnevmo podveska, Meridian audio. Rasmiy servis tarixi.",
    credit: true,
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "porsche",
    model: "panamera",
    year: 2019,
    trim: "4S",
    body: "liftback",
    fuel: "petrol",
    transmission: "robot",
    drive: "awd",
    engine: 2.9,
    power: 440,
    mileage: 31000,
    color: "black",
    paint: "original",
    owners: 1,
    price: 79000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1503376780353-7e6692767b70"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "ventilated_seats",
      "navigation",
      "camera_360",
      "adaptive_cruise",
      "lane_assist",
      "keyless_entry",
      "panoramic_roof",
    ],
    description: "Sport Chrono paket, keramik tormozlar emas. Ideal holat, garajda saqlangan.",
    promo: ["top"],
  },
  {
    owner: "dealer",
    dealer: true,
    brand: "porsche",
    model: "911",
    year: 2019,
    trim: "Carrera S",
    body: "coupe",
    fuel: "petrol",
    transmission: "robot",
    drive: "rwd",
    engine: 3.0,
    power: 450,
    mileage: 12000,
    color: "white",
    paint: "original",
    owners: 1,
    price: 128000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1614162692292-7ac56d7f7f1e"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "navigation",
      "rear_camera",
      "led_headlights",
      "keyless_entry",
    ],
    description: "992 avlod. Yangi holatda, minimal yurish. Porsche Approved sertifikati.",
    promo: ["featured"],
  },
  {
    owner: "malika",
    brand: "porsche",
    model: "boxster",
    year: 2020,
    trim: "718 GTS 4.0",
    body: "convertible",
    fuel: "petrol",
    transmission: "manual",
    drive: "rwd",
    engine: 4.0,
    power: 400,
    mileage: 9000,
    color: "yellow",
    paint: "original",
    owners: 1,
    price: 74000,
    currency: "USD",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1632245889029-e406faaa34cd"),
    features: ["abs", "airbags", "climate_control", "leather_seats", "heated_seats", "navigation", "led_headlights"],
    description: "Mexanik korobka — haqiqiy haydovchilar uchun. Atmosfera 4.0 dvigatel.",
  },
  {
    owner: "nodira",
    brand: "volvo",
    model: "xc60",
    year: 2019,
    trim: "T5 AWD Inscription",
    body: "crossover",
    fuel: "petrol",
    transmission: "automatic",
    drive: "awd",
    engine: 2.0,
    power: 249,
    mileage: 64000,
    color: "blue",
    paint: "original",
    owners: 1,
    price: 33000,
    currency: "USD",
    region: "bukhara",
    city: "Buxoro",
    photo: P("1629897048514-3dd7414fe72a"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "panoramic_roof",
      "navigation",
      "camera_360",
      "lane_assist",
      "blind_spot",
    ],
    description: "Eng xavfsiz krossoverlardan biri. Inscription komplektatsiya.",
  },
  {
    owner: "dilshod",
    brand: "bmw",
    model: "4-series",
    year: 2020,
    trim: "M4 Competition",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 3.0,
    power: 510,
    mileage: 22000,
    color: "gray",
    paint: "original",
    owners: 1,
    price: 61000,
    currency: "USD",
    region: "samarkand",
    city: "Samarqand",
    photo: P("1580273916550-e323be2ae537"),
    features: [
      "abs",
      "airbags",
      "climate_control",
      "leather_seats",
      "heated_seats",
      "navigation",
      "rear_camera",
      "led_headlights",
      "keyless_entry",
    ],
    description: "M4 Competition, karbon tom. Hech qanday tuning yo‘q, zavod holati.",
  },
  {
    owner: "jasur",
    brand: "bmw",
    model: "2-series",
    year: 2018,
    trim: "230i Coupe",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 2.0,
    power: 252,
    mileage: 57000,
    color: "white",
    paint: "original",
    owners: 2,
    price: 23500,
    currency: "USD",
    region: "fergana",
    city: "Farg‘ona",
    photo: P("1537984822441-cff330075342"),
    features: ["abs", "airbags", "climate_control", "rear_camera", "multimedia", "led_headlights"],
    description: "Ixcham va tezkor kupe. Shahar uchun juda qulay.",
    promo: ["urgent"],
  },
  // moderation queue / workflow demo
  {
    owner: "malika",
    brand: "hyundai",
    model: "elantra",
    year: 2022,
    trim: "2.0 MPI",
    body: "sedan",
    fuel: "petrol",
    transmission: "automatic",
    drive: "fwd",
    engine: 2.0,
    power: 150,
    mileage: 12000,
    color: "red",
    paint: "original",
    owners: 1,
    price: 245000000,
    currency: "UZS",
    region: "tashkent-city",
    city: "Toshkent",
    photo: P("1550355291-bbee04a92027"),
    features: ["abs", "airbags", "climate_control", "rear_camera", "multimedia"],
    description: "Yangi kabi. Kafolat bor. Tez sotiladi.",
    status: "pending",
  },
  {
    owner: "jasur",
    brand: "bmw",
    model: "4-series",
    year: 2018,
    trim: "430i Gran Coupe",
    body: "coupe",
    fuel: "petrol",
    transmission: "automatic",
    drive: "rwd",
    engine: 2.0,
    power: 252,
    mileage: 70000,
    color: "blue",
    paint: "original",
    owners: 2,
    price: 35000,
    currency: "USD",
    region: "fergana",
    city: "Farg‘ona",
    photo: P("1502877338535-766e1452684a"),
    features: ["abs", "airbags", "climate_control", "navigation"],
    description: "Batafsil ma’lumot uchun qo‘ng‘iroq qiling: 90 123 45 67",
    status: "pending",
  },
  {
    owner: "nodira",
    brand: "chevrolet",
    model: "corvette",
    year: 2016,
    trim: "Z06",
    body: "coupe",
    fuel: "petrol",
    transmission: "manual",
    drive: "rwd",
    engine: 6.2,
    power: 659,
    mileage: 40000,
    color: "purple",
    paint: "fully_painted",
    owners: 3,
    price: 45000,
    currency: "USD",
    region: "bukhara",
    city: "Buxoro",
    photo: P("1619405399517-d7fce0f13302"),
    features: ["abs", "airbags"],
    description: "Tuning qilingan.",
    status: "rejected",
  },
];

async function cachedPhoto(photoId: string): Promise<Buffer> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${photoId}.jpg`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const res = await fetch(`https://images.unsplash.com/${photoId}?w=1800&q=80&fm=jpg`);
  if (!res.ok) throw new Error(`Photo ${photoId}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(file, buf);
  return buf;
}

async function ensureUser(u: DemoUser): Promise<string> {
  const existing = await sql<{ id: string }[]>`select id from auth.users where email = ${u.email} limit 1`;
  if (existing[0]) return existing[0].id;
  const { data, error } = await supabase.auth.admin.createUser({
    email: u.email,
    phone: u.phone.replace("+", ""),
    password: DEMO_PASSWORD,
    email_confirm: true,
    phone_confirm: true,
    user_metadata: { full_name: u.fullName },
  });
  if (error || !data.user) throw new Error(`createUser ${u.email}: ${error?.message}`);
  return data.user.id;
}

async function main() {
  console.log("→ users");
  const ids: Record<string, string> = {};
  for (const u of DEMO_USERS) {
    ids[u.key] = await ensureUser(u);
    await sql`
      update public.profiles
         set full_name = ${u.fullName}, role = ${u.role ?? "user"}, region_code = ${u.region}, city = ${u.city},
             last_seen_at = now() - (random() * interval '3 days')
       where id = ${ids[u.key]!}`;
  }

  console.log("→ cleanup previous demo data");
  const demoOwnerIds = Object.values(ids);
  const oldImages = await sql<{ storage_path: string }[]>`
    select storage_path from public.vehicle_images where owner_id = any(${demoOwnerIds}::uuid[])`;
  const oldPaths = oldImages.flatMap((r) => [`${r.storage_path}-lg.webp`, `${r.storage_path}-sm.webp`]);
  for (let i = 0; i < oldPaths.length; i += 100) {
    await supabase.storage.from("vehicle-images").remove(oldPaths.slice(i, i + 100));
  }
  await sql`delete from public.reports where reporter_id = any(${demoOwnerIds}::uuid[])`;
  await sql`delete from public.payments where user_id = any(${demoOwnerIds}::uuid[])`;
  await sql`delete from public.conversations where buyer_id = any(${demoOwnerIds}::uuid[])`;
  await sql`delete from public.notifications where user_id = any(${demoOwnerIds}::uuid[])`;
  await sql`delete from public.vehicles where owner_id = any(${demoOwnerIds}::uuid[])`;

  console.log("→ dealership");
  const [dealership] = await sql<{ id: string }[]>`
    insert into public.dealerships (owner_id, slug, name, legal_name, tin, description, phone, email, website, telegram,
                                    region_code, city, address, working_hours, status, verified_at)
    values (${ids.dealer!}, 'premium-motors', 'Premium Motors Toshkent', '"Premium Motors" MChJ', '305123456',
            'Toshkentdagi premium avtomobillar avtosaloni. Har bir avtomobil 120 bandli texnik tekshiruvdan o‘tadi. Kredit, lizing va trade-in xizmatlari.',
            '+998712001020', 'sales@premiummotors.uz', 'https://premiummotors.uz', 'premiummotors_uz',
            'tashkent-city', 'Toshkent', 'Yunusobod tumani, Amir Temur ko‘chasi, 108', 'Du–Sha: 09:00–20:00, Ya: 10:00–18:00',
            'verified', now())
    on conflict (owner_id) do update set status = 'verified', verified_at = now()
    returning id`;

  const brandRows = await sql<{ id: number; slug: string }[]>`select id, slug from public.brands`;
  const modelRows = await sql<
    { id: number; slug: string; brand_id: number }[]
  >`select id, slug, brand_id from public.models`;
  const brandId = (slug: string) => brandRows.find((b) => b.slug === slug)?.id;
  const modelId = (bId: number, slug: string) => modelRows.find((m) => m.brand_id === bId && m.slug === slug)?.id;

  console.log(`→ ${LISTINGS.length} listings (downloading & processing photos)`);
  const created: { id: string; owner: string; status: string }[] = [];
  for (const [i, l] of LISTINGS.entries()) {
    const bId = brandId(l.brand);
    const mId = bId ? modelId(bId, l.model) : undefined;
    if (!bId || !mId) throw new Error(`Unknown brand/model ${l.brand}/${l.model}`);
    const ownerId = ids[l.owner]!;
    const status = l.status ?? "active";
    const ownerUser = DEMO_USERS.find((u) => u.key === l.owner)!;
    const daysAgo = (i * 7) % 26;
    const priceUsd = l.currency === "USD" ? l.price : Math.round(l.price / 12800);
    const [vehicle] = await sql<{ id: string }[]>`
      insert into public.vehicles (
        owner_id, dealership_id, brand_id, model_id, trim, year, mileage_km, price, currency, price_usd,
        is_negotiable, exchange_possible, credit_available, body_type, fuel_type, transmission, drive_type,
        condition, paint_condition, engine_volume, power_hp, color, owners_count, customs_cleared, description,
        features, region_code, city, contact_phone, show_phone, status, rejection_reason,
        submitted_at, published_at, expires_at, bumped_at, views_count, favorites_count,
        featured_until, top_until, urgent_until, fingerprint
      ) values (
        ${ownerId}, ${l.dealer ? dealership!.id : null}, ${bId}, ${mId}, ${l.trim ?? null}, ${l.year}, ${l.mileage},
        ${l.price}, ${l.currency}, ${priceUsd}, ${l.negotiable ?? false}, ${l.exchange ?? false}, ${l.credit ?? false},
        ${l.body}, ${l.fuel}, ${l.transmission}, ${l.drive}, ${l.condition ?? "used"}, ${l.paint}, ${l.engine}, ${l.power},
        ${l.color}, ${l.owners}, true, ${l.description}, ${l.features}, ${l.region}, ${l.city},
        ${l.dealer ? "+998712001020" : ownerUser.phone}, true, ${status},
        ${status === "rejected" ? "Rasmlar avtomobilning haqiqiy holatini ko‘rsatmaydi. Iltimos, tuning qilinmagan, haqiqiy rasmlarni yuklang." : null},
        now() - make_interval(days => ${daysAgo}),
        ${status === "active" ? sql`now() - make_interval(days => ${daysAgo})` : null},
        ${status === "active" ? sql`now() + make_interval(days => ${60 - daysAgo})` : null},
        ${status === "active" ? sql`now() - make_interval(days => ${daysAgo})` : null},
        ${status === "active" ? 40 + ((i * 137) % 900) : 0},
        0,
        ${l.promo?.includes("featured") ? sql`now() + interval '7 days'` : null},
        ${l.promo?.includes("top") ? sql`now() + interval '3 days'` : null},
        ${l.promo?.includes("urgent") ? sql`now() + interval '5 days'` : null},
        ${`${ownerId}:${bId}:${mId}:${l.year}:${Math.floor(l.mileage / 10000)}`}
      ) returning id`;
    const vehicleId = vehicle!.id;
    created.push({ id: vehicleId, owner: l.owner, status });

    const processed = await processVehicleImage(await cachedPhoto(l.photo));
    const base = `${ownerId}/${vehicleId}/${randomUUID()}`;
    for (const [suffix, buf] of [
      ["lg", processed.large],
      ["sm", processed.small],
    ] as const) {
      const { error } = await supabase.storage
        .from("vehicle-images")
        .upload(`${base}-${suffix}.webp`, buf, { contentType: "image/webp", upsert: true });
      if (error) throw new Error(`upload: ${error.message}`);
    }
    const publicBase = `${SUPABASE_URL}/storage/v1/object/public/vehicle-images/${base}`;
    await sql`
      insert into public.vehicle_images (vehicle_id, owner_id, storage_path, url_lg, url_sm, width, height, position, dhash, blur_data_url)
      values (${vehicleId}, ${ownerId}, ${base}, ${`${publicBase}-lg.webp`}, ${`${publicBase}-sm.webp`},
              ${processed.width}, ${processed.height}, 0, ${processed.dhash.toString()}, ${processed.blurDataUrl})`;
    await sql`update public.vehicles set cover_image_url = ${`${publicBase}-sm.webp`}, images_count = 1 where id = ${vehicleId}`;

    if (l.promo?.length && status === "active") {
      for (const type of l.promo) {
        await sql`
          insert into public.vehicle_promotions (vehicle_id, type, source, created_by, ends_at)
          values (${vehicleId}, ${type}, 'admin', ${ids.admin!}, now() + interval '5 days')`;
      }
    }
    process.stdout.write(".");
  }
  process.stdout.write("\n");

  console.log("→ moderation flags, stats, social data");
  const pendingWithPhone = created.filter((c) => c.status === "pending")[1];
  if (pendingWithPhone) {
    await sql`insert into public.moderation_flags (vehicle_id, kind, details) values (${pendingWithPhone.id}, 'contact_in_text', '{}')`;
  }

  const active = created.filter((c) => c.status === "active");
  for (const v of active) {
    await sql`
      insert into public.vehicle_daily_stats (vehicle_id, day, views, phone_reveals, favorites, messages)
      select ${v.id}, d::date, (10 + random() * 60)::int, (random() * 8)::int, (random() * 3)::int, (random() * 2)::int
        from generate_series(current_date - 13, current_date, interval '1 day') as d
      on conflict do nothing`;
  }

  const buyer = ids.buyer!;
  for (const v of active.slice(0, 5)) {
    await sql`insert into public.favorites (user_id, vehicle_id) values (${buyer}, ${v.id}) on conflict do nothing`;
  }

  const target = active.find((v) => v.owner === "malika")!;
  const [conv] = await sql<{ id: string }[]>`
    insert into public.conversations (vehicle_id, buyer_id, seller_id)
    values (${target.id}, ${buyer}, ${ids.malika!}) returning id`;
  const msgs: [string, string][] = [
    [buyer, "Assalomu alaykum! Mashina hali sotuvdami?"],
    [ids.malika!, "Va alaykum assalom, ha, sotuvda. Qachon ko‘rmoqchisiz?"],
    [buyer, "Ertaga soat 18:00 da Chilonzorda ko‘rsam bo‘ladimi?"],
    [ids.malika!, "Bo‘ladi, manzilni yozib yuboraman."],
  ];
  for (const [i, [sender, body]] of msgs.entries()) {
    await sql`
      insert into public.messages (conversation_id, sender_id, body, created_at)
      values (${conv!.id}, ${sender}, ${body}, now() - make_interval(mins => ${(msgs.length - i) * 7}))`;
  }

  await sql`
    insert into public.notifications (user_id, type, title, body, link)
    values (${ids.malika!}, 'listing_approved', 'E’loningiz tasdiqlandi', 'Toyota Corolla 2021 e’loni saytda chop etildi.', '/kabinet/elonlar'),
           (${buyer}, 'system', 'AutoSavdo’ga xush kelibsiz!', 'Sevimli avtomobillaringizni saqlang va sotuvchilar bilan bevosita yozishing.', '/avtomobillar')`;

  await sql`
    insert into public.reports (reporter_id, target_type, target_id, reason, details)
    values (${buyer}, 'vehicle', ${active[3]!.id}, 'wrong_info', 'Probeg e’londagidan ko‘proq ko‘rinadi.')`;

  console.log(`✓ Seed complete. Demo password for all users: ${DEMO_PASSWORD}`);
  for (const u of DEMO_USERS)
    console.log(`   ${u.key.padEnd(10)} ${u.email.padEnd(28)} ${u.phone}${u.role ? `  (${u.role})` : ""}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
