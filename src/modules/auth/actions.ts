"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { integrations } from "@/env";
import { profiles } from "@/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uzPhone } from "@/lib/validation/common";
import { createAction } from "@/server/action";
import { AppError } from "@/server/errors";

/** Step 1 of phone login: Supabase generates an OTP and calls our SMS hook. */
export const requestOtpAction = createAction(
  {
    auth: "public",
    rateLimit: "otpRequest",
    rateLimitKey: (input) => `phone:${input.phone}`,
    ipRateLimit: "otpRequestIp",
    honeypotField: "website",
    schema: z.object({ phone: uzPhone, website: z.string().optional() }),
  },
  async ({ phone }) => {
    if (!integrations.phoneAuth) throw new AppError("SMS_UNAVAILABLE");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({ phone, options: { channel: "sms" } });
    if (error) {
      console.warn("[auth] otp request failed", error.message);
      if (error.status === 429) throw new AppError("RATE_LIMITED");
      throw new AppError("INTERNAL", error.message);
    }
    return { phone };
  },
);

/** Step 2: verify the 6-digit code; Supabase sets the session cookies. */
export const verifyOtpAction = createAction(
  {
    auth: "public",
    rateLimit: "login",
    rateLimitKey: (input) => `phone:${input.phone}`,
    ipRateLimit: "loginIp",
    schema: z.object({ phone: uzPhone, token: z.string().regex(/^\d{6}$/, { message: "invalid" }) }),
  },
  async ({ phone, token }) => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
    if (error || !data.user) throw new AppError("VALIDATION", "invalid_code", { fields: { token: ["invalid_code"] } });
    const [profile] = await db
      .select({ fullName: profiles.fullName, status: profiles.status })
      .from(profiles)
      .where(eq(profiles.id, data.user.id))
      .limit(1);
    return { needsName: !profile?.fullName, suspended: profile?.status !== "active" };
  },
);

const password = z.string().min(8, { message: "password_short" }).max(72, { message: "too_long" });

export const emailSignInAction = createAction(
  {
    auth: "public",
    rateLimit: "login",
    rateLimitKey: (input) => `email:${input.email.toLowerCase()}`,
    ipRateLimit: "loginIp",
    schema: z.object({ email: z.string().trim().email({ message: "invalid_email" }), password }),
  },
  async ({ email, password: pwd }) => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pwd });
    if (error || !data.user)
      throw new AppError("VALIDATION", "invalid_credentials", { fields: { password: ["invalid_credentials"] } });
    const [profile] = await db
      .select({ fullName: profiles.fullName })
      .from(profiles)
      .where(eq(profiles.id, data.user.id))
      .limit(1);
    return { needsName: !profile?.fullName };
  },
);

export const emailSignUpAction = createAction(
  {
    auth: "public",
    rateLimit: "login",
    rateLimitKey: (input) => `signup:${input.email.toLowerCase()}`,
    ipRateLimit: "loginIp",
    honeypotField: "website",
    schema: z.object({
      email: z.string().trim().email({ message: "invalid_email" }),
      password,
      fullName: z.string().trim().min(2, { message: "too_short" }).max(80, { message: "too_long" }),
      website: z.string().optional(),
      redirectTo: z.string().url().optional(),
    }),
  },
  async ({ email, password: pwd, fullName, redirectTo }) => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password: pwd,
      options: { data: { full_name: fullName }, emailRedirectTo: redirectTo },
    });
    if (error) {
      if (error.status === 429) throw new AppError("RATE_LIMITED");
      throw new AppError("CONFLICT", error.message);
    }
    return { confirmationRequired: !data.session };
  },
);

/** Completes the profile right after first sign-in. */
export const completeProfileAction = createAction(
  {
    auth: "user",
    rateLimit: "profile",
    schema: z.object({ fullName: z.string().trim().min(2, { message: "too_short" }).max(80, { message: "too_long" }) }),
  },
  async ({ fullName }, { user }) => {
    const { withUser } = await import("@/db");
    await withUser(user.id, (tx) => tx.update(profiles).set({ fullName }).where(eq(profiles.id, user.id)));
    return { ok: true };
  },
);
