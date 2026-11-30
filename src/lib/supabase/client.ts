"use client";

import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/env";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

/** Singleton browser client (auth session from cookies; used for Realtime + OTP auth). */
export function getSupabaseBrowserClient() {
  if (!browserClient) {
    browserClient = createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey);
  }
  return browserClient;
}
