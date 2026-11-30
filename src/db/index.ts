import "server-only";

import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbExecutor = Database | Transaction;

const isServerless = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL || process.env.NETLIFY);

const globalForDb = globalThis as unknown as { __autosavdoSql?: ReturnType<typeof postgres> };

function createClient() {
  return postgres(env.DATABASE_URL, {
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: false,
    // Serverless functions (Netlify/Vercel/Lambda) each hold their own pool: keep it small and
    // let Supabase's pooler multiplex. A long-running server can afford more connections.
    max: env.DATABASE_POOL_MAX ?? (isServerless ? 3 : env.NODE_ENV === "production" ? 10 : 5),
    idle_timeout: 20,
    connect_timeout: 10,
  });
}

function getSql() {
  if (!globalForDb.__autosavdoSql) {
    globalForDb.__autosavdoSql = createClient();
  }
  return globalForDb.__autosavdoSql;
}

let _db: Database | undefined;

/**
 * Privileged database handle (bypasses RLS).
 * Only use it from trusted server code AFTER authorization has been checked
 * (admin actions, webhooks, cron jobs, counters). User-initiated mutations
 * should go through {@link withUser} so Postgres enforces RLS as well.
 */
export function getDb(): Database {
  if (!_db) {
    _db = drizzle(getSql(), { schema });
  }
  return _db;
}

export const db = new Proxy({} as Database, {
  get(_t, key) {
    const target = getDb();
    const value = Reflect.get(target, key, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

/**
 * Runs `fn` inside a transaction impersonating the given Supabase user:
 * `role authenticated` + JWT claims. Every statement is subject to Row Level
 * Security policies and column privileges, exactly like the Supabase Data API.
 */
export async function withUser<T>(userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ sub: userId, role: "authenticated" });
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('request.jwt.claims', ${claims}, true), set_config('role', 'authenticated', true)`,
    );
    return fn(tx);
  });
}

/**
 * Runs `fn` as the anonymous role. Public read models use this so that column
 * privileges (no phone numbers / VINs) are enforced by the database itself.
 */
export async function withAnon<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true)`,
    );
    return fn(tx);
  });
}

export { schema };
