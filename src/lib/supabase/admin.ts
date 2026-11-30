import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/env";

let client: ReturnType<typeof createClient> | undefined;

/**
 * Service-role Supabase client (bypasses RLS). Server-only: used for auth
 * administration (revoking sessions on ban) and seeding. Returns null when
 * SUPABASE_SERVICE_ROLE_KEY is not configured — callers must degrade gracefully.
 */
export function getSupabaseAdmin() {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!client) {
    client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
