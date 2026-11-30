/**
 * Row Level Security & privilege tests. They run against the local Supabase
 * database (`pnpm supabase start && pnpm db:reset && pnpm db:seed`) and execute
 * every statement as the real `anon` / `authenticated` roles with JWT claims —
 * exactly how Supabase's Data API, Realtime and our `withUser()` helper do.
 * Every test runs inside a transaction that is rolled back.
 */
import { createClient } from "@supabase/supabase-js";
import postgres, { type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const sql = postgres(process.env.DATABASE_URL!, { max: 2, prepare: false, onnotice: () => undefined });

class Rollback extends Error {}

async function as<T>(
  role: "anon" | "authenticated",
  userId: string | null,
  fn: (tx: TransactionSql) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await sql.begin(async (tx) => {
      const claims = JSON.stringify(userId ? { sub: userId, role } : { role });
      await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('role', ${role}, true)`;
      result = await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  return result as T;
}

async function expectPgError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code });
}

const ids: Record<string, string> = {};
let activeVehicle: { id: string; owner_id: string };
let pendingVehicle: { id: string; owner_id: string };
let conversation: { id: string; buyer_id: string; seller_id: string };

beforeAll(async () => {
  const users = await sql<{ email: string; id: string }[]>`
    select email, id from auth.users where email in ('buyer@autosavdo.local','malika@autosavdo.local','dilshod@autosavdo.local','admin@autosavdo.local')`;
  for (const u of users) ids[u.email.split("@")[0]!] = u.id;
  if (Object.keys(ids).length < 4) throw new Error("Seed data missing — run `pnpm db:seed` first");
  [activeVehicle] = await sql<{ id: string; owner_id: string }[]>`
    select id, owner_id from public.vehicles where status = 'active' and owner_id = ${ids.malika!} limit 1`;
  [pendingVehicle] = await sql<{ id: string; owner_id: string }[]>`
    select id, owner_id from public.vehicles where status = 'pending' limit 1`;
  [conversation] = await sql<{ id: string; buyer_id: string; seller_id: string }[]>`
    select id, buyer_id, seller_id from public.conversations where buyer_id = ${ids.buyer!} limit 1`;
});

afterAll(async () => {
  await sql.end();
});

describe("anonymous visitors", () => {
  it("only see published listings", async () => {
    const rows = await as(
      "anon",
      null,
      (tx) => tx`select status from public.vehicles where status not in ('active','sold')`,
    );
    expect(rows).toHaveLength(0);
    const active = await as("anon", null, (tx) => tx`select count(*)::int as n from public.vehicles`);
    expect(active[0]!.n).toBeGreaterThan(0);
  });

  it("cannot read contact phones, VINs or fingerprints", async () => {
    await expectPgError(
      as("anon", null, (tx) => tx`select contact_phone from public.vehicles limit 1`),
      "42501",
    );
    await expectPgError(
      as("anon", null, (tx) => tx`select vin from public.vehicles limit 1`),
      "42501",
    );
    await expectPgError(
      as("anon", null, (tx) => tx`select fingerprint from public.vehicles limit 1`),
      "42501",
    );
  });

  it("cannot read profiles; the public view exposes no phone/e-mail", async () => {
    await expectPgError(
      as("anon", null, (tx) => tx`select * from public.profiles limit 1`),
      "42501",
    );
    const rows = await as("anon", null, (tx) => tx`select * from public.public_profiles limit 1`);
    expect(Object.keys(rows[0]!)).not.toContain("phone");
    expect(Object.keys(rows[0]!)).not.toContain("email");
  });

  it("cannot read notifications, messages or audit logs", async () => {
    await expectPgError(
      as("anon", null, (tx) => tx`select * from public.notifications limit 1`),
      "42501",
    );
    await expectPgError(
      as("anon", null, (tx) => tx`select * from public.messages limit 1`),
      "42501",
    );
    await expectPgError(
      as("anon", null, (tx) => tx`select * from public.admin_audit_logs limit 1`),
      "42501",
    );
  });

  it("cannot write anything", async () => {
    await expectPgError(
      as(
        "anon",
        null,
        (tx) => tx`insert into public.favorites (user_id, vehicle_id) values (${ids.buyer!}, ${activeVehicle.id})`,
      ),
      "42501",
    );
  });
});

describe("profiles", () => {
  it("users read only their own profile", async () => {
    const rows = await as("authenticated", ids.buyer!, (tx) => tx`select id from public.profiles`);
    expect(rows.map((r) => r.id)).toEqual([ids.buyer]);
  });

  it("users cannot escalate their role or lift a suspension", async () => {
    await expectPgError(
      as("authenticated", ids.buyer!, (tx) => tx`update public.profiles set role = 'admin' where id = ${ids.buyer!}`),
      "42501",
    );
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) => tx`update public.profiles set status = 'active' where id = ${ids.buyer!}`,
      ),
      "42501",
    );
  });

  it("users can edit their own public fields only", async () => {
    const own = await as(
      "authenticated",
      ids.buyer!,
      (tx) => tx`update public.profiles set full_name = 'Test Name' where id = ${ids.buyer!} returning id`,
    );
    expect(own).toHaveLength(1);
    const other = await as(
      "authenticated",
      ids.buyer!,
      (tx) => tx`update public.profiles set full_name = 'Hacked' where id = ${ids.malika!} returning id`,
    );
    expect(other).toHaveLength(0);
  });
});

describe("listing workflow guard", () => {
  const draft = (owner: string, status = "draft", extra = sql``) =>
    sql`insert into public.vehicles (owner_id, brand_id, model_id, year, body_type, condition, status ${extra}) select ${owner}, m.brand_id, m.id, 2021, 'sedan', 'used', ${status} from public.models m limit 1`;

  it("rejects listings created as active or for another owner", async () => {
    await expectPgError(
      as("authenticated", ids.buyer!, (tx) => tx`${draft(ids.buyer!, "active")}`),
      "42501",
    );
    await expectPgError(
      as("authenticated", ids.buyer!, (tx) => tx`${draft(ids.malika!)}`),
      "42501",
    );
  });

  it("forces server-controlled columns on insert", async () => {
    const rows = await as(
      "authenticated",
      ids.buyer!,
      (tx) =>
        tx`insert into public.vehicles (owner_id, brand_id, model_id, year, body_type, condition, status, featured_until, views_count, published_at)
         select ${ids.buyer!}, m.brand_id, m.id, 2021, 'sedan', 'used', 'draft', now() + interval '1 year', 99999, now()
           from public.models m limit 1
         returning featured_until, views_count, published_at`,
    );
    expect(rows[0]).toMatchObject({ featured_until: null, views_count: 0, published_at: null });
  });

  it("rejects mismatched brand/model combinations", async () => {
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) =>
          tx`insert into public.vehicles (owner_id, brand_id, model_id, year, body_type, condition)
           select ${ids.buyer!}, b.id, m.id, 2021, 'sedan', 'used' from public.brands b, public.models m where m.brand_id <> b.id limit 1`,
      ),
      "23514",
    );
  });

  it("does not let owners publish without moderation", async () => {
    await expectPgError(
      as("authenticated", ids.buyer!, async (tx) => {
        const [v] = await tx`insert into public.vehicles (owner_id, brand_id, model_id, year, body_type, condition)
                             select ${ids.buyer!}, m.brand_id, m.id, 2021, 'sedan', 'used' from public.models m limit 1 returning id`;
        return tx`update public.vehicles set status = 'active' where id = ${v!.id}`;
      }),
      "42501",
    );
  });

  it("does not let users modify someone else's listing or protected columns", async () => {
    const res = await as(
      "authenticated",
      ids.buyer!,
      (tx) => tx`update public.vehicles set price = 1 where id = ${activeVehicle.id} returning id`,
    );
    expect(res).toHaveLength(0);
    await expectPgError(
      as(
        "authenticated",
        ids.malika!,
        (tx) =>
          tx`update public.vehicles set featured_until = now() + interval '1 year' where id = ${activeVehicle.id}`,
      ),
      "42501",
    );
    await expectPgError(
      as(
        "authenticated",
        ids.malika!,
        (tx) => tx`update public.vehicles set views_count = 1000000 where id = ${activeVehicle.id}`,
      ),
      "42501",
    );
  });

  it("sends material edits of a live listing back to moderation", async () => {
    const rows = await as(
      "authenticated",
      ids.malika!,
      (tx) =>
        tx`update public.vehicles set description = 'Yangilangan tavsif' where id = ${activeVehicle.id} returning status`,
    );
    expect(rows[0]!.status).toBe("pending");
  });

  it("hides other users' unpublished listings", async () => {
    const rows = await as(
      "authenticated",
      ids.dilshod!,
      (tx) => tx`select id from public.vehicles where id = ${pendingVehicle.id}`,
    );
    if (pendingVehicle.owner_id !== ids.dilshod) expect(rows).toHaveLength(0);
  });

  it("forbids calling the statistics function directly", async () => {
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) => tx`select public.record_vehicle_event(${activeVehicle.id}::uuid, 'view')`,
      ),
      "42501",
    );
  });
});

describe("messaging", () => {
  it("only participants can read a conversation and its messages", async () => {
    const asBuyer = await as(
      "authenticated",
      ids.buyer!,
      (tx) => tx`select count(*)::int as n from public.messages where conversation_id = ${conversation.id}`,
    );
    expect(asBuyer[0]!.n).toBeGreaterThan(0);
    const asStranger = await as(
      "authenticated",
      ids.dilshod!,
      (tx) => tx`select count(*)::int as n from public.messages where conversation_id = ${conversation.id}`,
    );
    expect(asStranger[0]!.n).toBe(0);
    const conv = await as(
      "authenticated",
      ids.dilshod!,
      (tx) => tx`select id from public.conversations where id = ${conversation.id}`,
    );
    expect(conv).toHaveLength(0);
  });

  it("strangers cannot post into a conversation or impersonate senders", async () => {
    await expectPgError(
      as(
        "authenticated",
        ids.dilshod!,
        (tx) =>
          tx`insert into public.messages (conversation_id, sender_id, body) values (${conversation.id}, ${ids.dilshod!}, 'spam')`,
      ),
      "42501",
    );
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) =>
          tx`insert into public.messages (conversation_id, sender_id, body) values (${conversation.id}, ${ids.malika!}, 'fake')`,
      ),
      "42501",
    );
  });

  it("server time wins over client-supplied timestamps", async () => {
    const rows = await as(
      "authenticated",
      ids.buyer!,
      (tx) =>
        tx`insert into public.messages (conversation_id, sender_id, body, created_at) values (${conversation.id}, ${ids.buyer!}, 'hi', '2001-01-01') returning created_at`,
    );
    expect(new Date(rows[0]!.created_at).getFullYear()).toBeGreaterThan(2020);
  });

  it("messages cannot be edited or deleted by users", async () => {
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) => tx`update public.messages set body = 'edited' where conversation_id = ${conversation.id}`,
      ),
      "42501",
    );
    await expectPgError(
      as(
        "authenticated",
        ids.buyer!,
        (tx) => tx`delete from public.messages where conversation_id = ${conversation.id}`,
      ),
      "42501",
    );
  });
});

describe("favorites, reports, payments, dealerships", () => {
  it("only active listings can be favorited", async () => {
    await expectPgError(
      as(
        "authenticated",
        ids.dilshod!,
        (tx) => tx`insert into public.favorites (user_id, vehicle_id) values (${ids.dilshod!}, ${pendingVehicle.id})`,
      ),
      "42501",
    );
    const ok = await as(
      "authenticated",
      ids.dilshod!,
      (tx) =>
        tx`insert into public.favorites (user_id, vehicle_id) values (${ids.dilshod!}, ${activeVehicle.id}) on conflict do nothing returning vehicle_id`,
    );
    expect(ok.length).toBeLessThanOrEqual(1);
  });

  it("reports always start open and unhandled", async () => {
    const rows = await as(
      "authenticated",
      ids.dilshod!,
      (tx) =>
        tx`insert into public.reports (reporter_id, target_type, target_id, reason, status, resolution_note)
         values (${ids.dilshod!}, 'vehicle', ${activeVehicle.id}, 'spam', 'resolved', 'self-resolved') returning status, resolution_note`,
    );
    expect(rows[0]).toMatchObject({ status: "open", resolution_note: null });
  });

  it("payments created by users are always pending", async () => {
    const rows = await as(
      "authenticated",
      ids.malika!,
      (tx) =>
        tx`insert into public.payments (user_id, provider, amount_uzs, vehicle_id, status, paid_at, provider_transaction_id)
         values (${ids.malika!}, 'click', 15000, ${activeVehicle.id}, 'paid', now(), 'forged') returning status, paid_at, provider_transaction_id`,
    );
    expect(rows[0]).toMatchObject({ status: "pending", paid_at: null, provider_transaction_id: null });
    await expectPgError(
      as(
        "authenticated",
        ids.malika!,
        (tx) => tx`update public.payments set status = 'paid' where user_id = ${ids.malika!}`,
      ),
      "42501",
    );
  });

  it("dealership applications always start pending", async () => {
    const rows = await as(
      "authenticated",
      ids.dilshod!,
      (tx) =>
        tx`insert into public.dealerships (owner_id, slug, name, phone, region_code, status, verified_at)
         values (${ids.dilshod!}, 'test-dealer-rls', 'Test', '+998901234567', 'samarkand', 'verified', now()) returning status, verified_at`,
    );
    expect(rows[0]).toMatchObject({ status: "pending", verified_at: null });
  });

  it("dealership TINs are not publicly readable", async () => {
    await expectPgError(
      as("anon", null, (tx) => tx`select tin from public.dealerships limit 1`),
      "42501",
    );
  });
});

describe("administration", () => {
  it("audit logs are visible to admins only and immutable for everyone", async () => {
    const asUser = await as(
      "authenticated",
      ids.buyer!,
      (tx) => tx`select count(*)::int as n from public.admin_audit_logs`,
    );
    expect(asUser[0]!.n).toBe(0);
    await expectPgError(
      as(
        "authenticated",
        ids.admin!,
        (tx) => tx`insert into public.admin_audit_logs (action, entity_type) values ('fake', 'x')`,
      ),
      "42501",
    );
    await expectPgError(
      as("authenticated", ids.admin!, (tx) => tx`delete from public.admin_audit_logs`),
      "42501",
    );
  });

  it("staff can see the moderation queue, regular users cannot", async () => {
    const staff = await as(
      "authenticated",
      ids.admin!,
      (tx) => tx`select count(*)::int as n from public.vehicles where status = 'pending'`,
    );
    const user = await as(
      "authenticated",
      ids.dilshod!,
      (tx) =>
        tx`select count(*)::int as n from public.vehicles where status = 'pending' and owner_id <> ${ids.dilshod!}`,
    );
    expect(staff[0]!.n).toBeGreaterThan(0);
    expect(user[0]!.n).toBe(0);
  });
});

describe("storage policies", () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  it("users can upload only into their own folder", async () => {
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({
      email: "buyer@autosavdo.local",
      password: "AutoSavdo2026!",
    });
    expect(error).toBeNull();
    const userId = data.user!.id;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );

    const foreign = await client.storage
      .from("vehicle-images")
      .upload(`${ids.malika}/rls-test.png`, png, { contentType: "image/jpeg" });
    expect(foreign.error).not.toBeNull();

    const ownPath = `${userId}/rls-test-${Date.now()}.jpg`;
    const own = await client.storage.from("vehicle-images").upload(ownPath, png, { contentType: "image/jpeg" });
    expect(own.error).toBeNull();
    await client.storage.from("vehicle-images").remove([ownPath]);

    const badType = await client.storage
      .from("vehicle-images")
      .upload(`${userId}/x.svg`, Buffer.from("<svg/>"), { contentType: "image/svg+xml" });
    expect(badType.error).not.toBeNull();
  });
});
