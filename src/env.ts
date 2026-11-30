import { z } from "zod";

/**
 * Centralised, validated environment configuration.
 *
 * Required values throw a descriptive error on first access so that a missing
 * secret fails fast at runtime, while optional integrations (Redis,
 * Meilisearch, Resend, SMS, payments, Sentry, PostHog) degrade gracefully and
 * report themselves as "not configured".
 */

const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).optional(),
  // Optional: only auth administration (instant session revocation on ban) and seeding need it.
  SUPABASE_SERVICE_ROLE_KEY: optional,
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),

  UPSTASH_REDIS_REST_URL: optional,
  UPSTASH_REDIS_REST_TOKEN: optional,

  MEILISEARCH_HOST: optional,
  MEILISEARCH_API_KEY: optional,
  MEILISEARCH_INDEX: z.string().default("vehicles"),

  RESEND_API_KEY: optional,
  EMAIL_FROM: z.string().default("AutoSavdo <no-reply@autosavdo.uz>"),

  SMS_PROVIDER: z.enum(["eskiz", "console"]).default("console"),
  ESKIZ_EMAIL: optional,
  ESKIZ_PASSWORD: optional,
  ESKIZ_SENDER: z.string().default("4546"),
  SUPABASE_AUTH_SMS_HOOK_SECRET: optional,

  CLICK_SERVICE_ID: optional,
  CLICK_MERCHANT_ID: optional,
  CLICK_MERCHANT_USER_ID: optional,
  CLICK_SECRET_KEY: optional,

  PAYME_MERCHANT_ID: optional,
  PAYME_KEY: optional,
  PAYME_CHECKOUT_URL: z.string().url().default("https://checkout.paycom.uz"),

  CRON_SECRET: optional,
  IP_HASH_SALT: z.string().default("autosavdo-dev-salt"),
  // Header holding the real client IP (e.g. "cf-connecting-ip" behind Cloudflare). Auto-detected when empty.
  CLIENT_IP_HEADER: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : undefined)),

  SENTRY_DSN: optional,
  POSTHOG_API_KEY: optional,
  NEXT_PUBLIC_POSTHOG_KEY: optional,
  NEXT_PUBLIC_POSTHOG_HOST: z.string().url().default("https://eu.i.posthog.com"),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | undefined;

function load(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\nSee .env.example for documentation.`);
  }
  cached = parsed.data;
  return cached;
}

export const env = new Proxy({} as ServerEnv, {
  get(_target, key: string) {
    return load()[key as keyof ServerEnv];
  },
});

export const integrations = {
  get supabaseAdmin() {
    return Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
  },
  get redis() {
    return Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);
  },
  get meilisearch() {
    return Boolean(env.MEILISEARCH_HOST);
  },
  get email() {
    return Boolean(env.RESEND_API_KEY);
  },
  get sms() {
    return env.SMS_PROVIDER === "eskiz" && Boolean(env.ESKIZ_EMAIL && env.ESKIZ_PASSWORD);
  },
  /** Phone OTP login: real SMS delivery, or development (codes are printed to the server log). */
  get phoneAuth() {
    return this.sms || env.NODE_ENV !== "production" || process.env.PHONE_AUTH_ENABLED === "1";
  },
  get click() {
    return Boolean(env.CLICK_SERVICE_ID && env.CLICK_MERCHANT_ID && env.CLICK_SECRET_KEY);
  },
  get payme() {
    return Boolean(env.PAYME_MERCHANT_ID && env.PAYME_KEY);
  },
};

/** Values that are safe to expose to the browser. */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "",
  posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
};
