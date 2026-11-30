import "server-only";

import * as Sentry from "@sentry/nextjs";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { getSessionUser, isAdmin, isStaff, type SessionUser } from "./auth";
import { AppError, fromDatabaseError, type ErrorCode } from "./errors";
import { enforceRateLimit, type RateLimitName } from "./rate-limit";
import { getClientIp, hashIdentifier } from "./request";

export type ActionError = { code: ErrorCode; fields?: Record<string, string[]> };
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ActionError };

type AuthLevel = "public" | "user" | "staff" | "admin";

type Ctx<A extends AuthLevel> = {
  user: A extends "public" ? SessionUser | null : SessionUser;
  ip: string;
};

type Options<S extends z.ZodType | undefined, A extends AuthLevel> = {
  schema?: S;
  auth: A;
  rateLimit?: RateLimitName;
  /**
   * Custom identifier for `rateLimit` derived from the validated input (e.g. phone
   * number or e-mail). Defaults to the user id, or the hashed client IP.
   */
  rateLimitKey?: (input: S extends z.ZodType ? z.output<S> : undefined) => string;
  /** Additional limit keyed by the hashed client IP. */
  ipRateLimit?: RateLimitName;
  /** Honeypot: reject submissions where this hidden field is filled in. */
  honeypotField?: string;
};

export function toActionError(error: unknown): ActionError {
  if (error instanceof AppError) return { code: error.code, fields: error.fields };
  if (error instanceof z.ZodError) {
    const fields: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_";
      (fields[key] ??= []).push(issue.message);
    }
    return { code: "VALIDATION", fields };
  }
  const dbError = fromDatabaseError(error);
  if (dbError) return { code: dbError.code };
  return { code: "INTERNAL" };
}

/**
 * Wraps a server action with: input validation (Zod), authentication &
 * role checks, rate limiting, honeypot spam protection and uniform error
 * handling. Returns a serialisable {@link ActionResult}.
 */
export function createAction<S extends z.ZodType | undefined, A extends AuthLevel, R>(
  options: Options<S, A>,
  handler: (input: S extends z.ZodType ? z.output<S> : undefined, ctx: Ctx<A>) => Promise<R>,
) {
  return async (rawInput?: S extends z.ZodType ? z.input<S> : undefined): Promise<ActionResult<R>> => {
    try {
      if (
        options.honeypotField &&
        rawInput &&
        typeof rawInput === "object" &&
        (rawInput as Record<string, unknown>)[options.honeypotField]
      ) {
        throw new AppError("SPAM_DETECTED");
      }

      const user = await getSessionUser();
      if (options.auth !== "public") {
        if (!user) throw new AppError("UNAUTHORIZED");
        if (user.status !== "active") throw new AppError("ACCOUNT_SUSPENDED");
        if (options.auth === "staff" && !isStaff(user)) throw new AppError("FORBIDDEN");
        if (options.auth === "admin" && !isAdmin(user)) throw new AppError("FORBIDDEN");
      }

      const ip = await getClientIp();
      if (options.ipRateLimit) {
        await enforceRateLimit(options.ipRateLimit, hashIdentifier(ip));
      }

      const input = options.schema ? await options.schema.parseAsync(rawInput) : undefined;
      if (options.rateLimit) {
        const key = options.rateLimitKey
          ? hashIdentifier(options.rateLimitKey(input as never))
          : (user?.id ?? hashIdentifier(ip));
        await enforceRateLimit(options.rateLimit, key);
      }
      const data = await handler(input as never, { user: user as Ctx<A>["user"], ip });
      return { ok: true, data };
    } catch (error) {
      unstable_rethrow(error);
      const actionError = toActionError(error);
      if (actionError.code === "INTERNAL") {
        console.error("[action] unexpected error", error);
        Sentry.captureException(error);
      } else if (process.env.NODE_ENV !== "production") {
        console.warn(`[action] ${actionError.code}`, actionError.fields ?? "", (error as Error)?.message ?? "");
      }
      return { ok: false, error: actionError };
    }
  };
}
