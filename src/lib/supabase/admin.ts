import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/env";

let client: ReturnType<typeof createClient> | undefined;

/**
 * Service-role Supabase client (bypasses RLS). Server-only: used for storage
 * maintenance, auth administration (ban/unban) and seeding.
 */
export function getSupabaseAdmin() {
  if (!client) {
    client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
