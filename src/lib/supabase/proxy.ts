import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";

/**
 * Refreshes the Supabase auth session cookies on every matched request so that
 * Server Components always see a valid, non-expired access token.
 * When `checkStaff` is set, also resolves whether the user is active staff
 * (one indexed lookup through PostgREST, RLS-scoped to the user's own row).
 */
export async function refreshSupabaseSession(
  request: NextRequest,
  response: NextResponse,
  options: { checkStaff?: boolean } = {},
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { response, userId: null as string | null, isStaff: false };

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        for (const { name, value, options: cookieOptions } of cookiesToSet)
          response.cookies.set(name, value, cookieOptions);
      },
    },
  });

  // getClaims() validates the JWT (and refreshes it when expired).
  const { data } = await supabase.auth.getClaims();
  const userId = (data?.claims?.sub as string | undefined) ?? null;

  let isStaff = false;
  if (options.checkStaff && userId) {
    const { data: profile } = await supabase.from("profiles").select("role, status").eq("id", userId).maybeSingle();
    isStaff = Boolean(
      profile && profile.status === "active" && (profile.role === "admin" || profile.role === "moderator"),
    );
  }
  return { response, userId, isStaff };
}
