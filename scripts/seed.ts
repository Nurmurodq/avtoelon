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

import { DEMO_PASSWORD, DEMO_USERS, LISTINGS, type DemoUser } from "./seed-data";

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
