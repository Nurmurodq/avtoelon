import "server-only";

import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";

import { db } from "@/db";
import { profiles, dealerships, type UserRole, type AccountStatus, type DealershipStatus } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AppError } from "./errors";

export type SessionUser = {
  id: string;
  role: UserRole;
  status: AccountStatus;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  locale: string;
  dealership: { id: string; slug: string; name: string; status: DealershipStatus } | null;
};

/**
 * Resolves the signed-in user for the current request (deduplicated per
 * request). The JWT is verified via `getClaims()`; role & status always come
 * from the database, never from client-controlled metadata.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Session validation compares token expiry with the current time → request-time only.
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (error || !userId) return null;

  const [row] = await db
    .select({
      id: profiles.id,
      role: profiles.role,
      status: profiles.status,
      fullName: profiles.fullName,
      phone: profiles.phone,
      email: profiles.email,
      avatarUrl: profiles.avatarUrl,
      locale: profiles.locale,
      dealershipId: dealerships.id,
      dealershipSlug: dealerships.slug,
      dealershipName: dealerships.name,
      dealershipStatus: dealerships.status,
    })
    .from(profiles)
    .leftJoin(dealerships, eq(dealerships.ownerId, profiles.id))
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    role: row.role,
    status: row.status,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    avatarUrl: row.avatarUrl,
    locale: row.locale,
    dealership: row.dealershipId
      ? { id: row.dealershipId, slug: row.dealershipSlug!, name: row.dealershipName!, status: row.dealershipStatus! }
      : null,
  };
});

export function isStaff(user: Pick<SessionUser, "role" | "status"> | null): boolean {
  return Boolean(user && user.status === "active" && (user.role === "admin" || user.role === "moderator"));
}

export function isAdmin(user: Pick<SessionUser, "role" | "status"> | null): boolean {
  return Boolean(user && user.status === "active" && user.role === "admin");
}

/** For server actions / route handlers: throws typed errors. */
export async function requireUser(options: { allowSuspended?: boolean } = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AppError("UNAUTHORIZED");
  if (!options.allowSuspended && user.status !== "active") throw new AppError("ACCOUNT_SUSPENDED");
  return user;
}

export async function requireStaff(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isStaff(user)) throw new AppError("FORBIDDEN");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isAdmin(user)) throw new AppError("FORBIDDEN");
  return user;
}
