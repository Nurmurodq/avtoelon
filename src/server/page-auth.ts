import "server-only";

import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { redirect } from "@/i18n/navigation";

import { getSessionUser, isAdmin, isStaff, type SessionUser } from "./auth";

/** For Server Components: redirects anonymous visitors to the login page. */
export async function requirePageUser(returnTo: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const locale = await getLocale();
    return redirect({ href: `/kirish?next=${encodeURIComponent(returnTo)}`, locale });
  }
  return user;
}

/** Staff-only pages respond with 404 to everyone else (does not reveal the admin area). */
export async function requirePageStaff(returnTo: string, level: "staff" | "admin" = "staff"): Promise<SessionUser> {
  const user = await requirePageUser(returnTo);
  if (level === "admin" ? !isAdmin(user) : !isStaff(user)) notFound();
  return user;
}
