# AutoSavdo

Premium automotive marketplace for Uzbekistan — buy and sell new and used cars, with verified dealerships,
realtime chat, moderation and paid promotions. Uzbek (Latin) is the default language; Russian and English are
fully translated.

- **Buyers:** typo-tolerant search, brand/model SEO pages, rich filters (price, year, mileage, fuel, transmission,
  body, drive, condition, region, seller type, credit/exchange/customs), favourites, phone reveal, realtime chat,
  reports.
- **Sellers:** 5-step sell wizard (specs, multi-photo upload with drag-reorder and previews, price & location,
  preview), drafts, moderation, pause/resume/sold/delete, per-listing statistics, TOP / VIP / Urgent promotions
  paid with Click or Payme, notifications.
- **Dealerships:** public profile & inventory, verification workflow, dealer dashboard, auto-approval for verified
  dealers.
- **Staff:** admin panel with statistics, moderation queue (duplicate / banned-word / price-anomaly flags), listings,
  users (ban/role), dealership verification, reports, featured placements, plans & prices, payments, audit log and
  platform settings.

## Tech stack

| Area           | Choice                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------- |
| Framework      | Next.js 16 (App Router, Cache Components / PPR, Server Actions, Route Handlers, `proxy.ts`)  |
| UI             | React 19, TypeScript (strict), Tailwind CSS 4, shadcn/ui + Radix, Framer Motion, Lucide      |
| Client state   | TanStack Query, Zustand, React Hook Form + Zod                                               |
| Data           | Supabase (Postgres 17, Auth, Realtime, Storage, RLS), Drizzle ORM, Postgres full-text search |
| Search & cache | Meilisearch (Postgres FTS fallback), Upstash Redis (cache + rate limiting)                   |
| Media          | Sharp (EXIF/GPS stripping, WebP variants, blur placeholders, perceptual hashes)              |
| Integrations   | Eskiz.uz SMS, Resend e-mail, Click & Payme, Sentry, PostHog                                  |
| i18n           | next-intl (root params, `as-needed` prefixes: `/`, `/ru`, `/en`)                             |
| Quality        | Vitest + Testing Library, Playwright, Storybook, ESLint, Prettier, Husky, GitHub Actions     |
| Delivery       | Vercel (with crons) or Docker (standalone output)                                            |

## Architecture

A modular monolith: every domain owns its server code in `src/modules/<domain>` and exposes queries, a service
layer and Server Actions. Pages and components never talk to the database directly.

```
src/
  app/[locale]/        Pages (public, kirish, sotish, kabinet/*, admin/*), error & not-found UI
  app/api/             Webhooks (Supabase SMS hook, Click, Payme), uploads, cron, /api/me
  modules/             admin, audit, auth, catalog, dealerships, email, favorites, maintenance, messaging,
                       moderation, notifications, payments, search, settings, sms, users, vehicles
  server/              createAction (auth + Zod + rate limit + typed results), errors, cache, rate-limit
  db/                  Drizzle schema and connection helpers
  components/          Feature components + ui/ (shadcn)
  lib/                 Shared pure code: validation schemas, formatting, slugs, SEO, enums
  i18n/ messages/      Routing, request config, uz/ru/en dictionaries (key parity is tested)
supabase/migrations/   Schema, security (RLS, grants, triggers, storage policies), reference data
```

**Data access.** Three entry points in `src/db`:

- `withAnon(fn)` — public reads executed as the `anon` role, so RLS also guards public pages;
- `withUser(userId, fn)` — user writes in a transaction with `request.jwt.claims` + `role authenticated`, so every
  mutation passes RLS, column grants and guard triggers even if application code has a bug;
- `db` — privileged connection reserved for admin services, webhooks and maintenance (always behind an explicit
  staff/owner check).

**Server Actions** are built with `createAction` (`src/server/action.ts`): session lookup, role checks, Zod
validation, per-account and per-IP rate limits and a typed `{ ok, data } | { ok: false, error }` result. Errors are
centralised in `src/server/errors.ts` (database errors are mapped to safe codes; internals never reach the client).

**Rendering & caching.** Public pages are prerendered shells (Partial Prerendering); listing data is cached with
`'use cache'` + `cacheTag` and a Redis layer, and invalidated precisely (`vehicle:<number>`, `vehicles`, `featured`,
…) after every write. The signed-in user is loaded client-side from `/api/me`, which keeps public pages cacheable.

**Search.** Listings are indexed in Meilisearch (typo tolerance, facets, promoted listings first). If Meilisearch is
not configured or unavailable, the same query runs on Postgres FTS. A nightly cron re-indexes everything.

## Getting started

Prerequisites: Node.js 22, pnpm 10, Docker.

```bash
pnpm install
```

```bash
pnpm supabase start
```

```bash
cp .env.example .env.local
```

Fill `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from `pnpm supabase status`. Create
`supabase/.env` with the secret of the local Send-SMS hook (any Standard Webhooks secret, also put it in
`.env.local` as `SUPABASE_AUTH_SMS_HOOK_SECRET`):

```bash
echo "SUPABASE_AUTH_SMS_HOOK_SECRET=v1,whsec_$(openssl rand -base64 32)" > supabase/.env
```

Optional local Meilisearch + Redis (values in `.env.example` match `docker-compose.yml`):

```bash
docker compose up -d meilisearch redis redis-rest
```

Apply migrations and load demo data (users, a dealership and ~30 listings with photos):

```bash
pnpm db:reset
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

With Meilisearch running, build the index once the dev server is up:

```bash
pnpm search:reindex
```

### Demo accounts

All demo accounts use the password `AutoSavdo2026!` (e-mail login tab).

| Role      | E-mail                      | Phone (test OTP `123456`) |
| --------- | --------------------------- | ------------------------- |
| Admin     | `admin@autosavdo.local`     | +998 90 123 45 67         |
| Moderator | `moderator@autosavdo.local` | —                         |
| Dealer    | `dealer@autosavdo.local`    | +998 90 111 22 33         |
| Seller    | `dilshod@autosavdo.local`   | —                         |
| Seller    | `malika@autosavdo.local`    | —                         |
| Buyer     | `buyer@autosavdo.local`     | +998 90 765 43 21         |

Other phone numbers work too: in development (`SMS_PROVIDER=console`) the OTP is printed to the server log. In
production the phone tab is shown only once real SMS delivery (Eskiz) is configured; until then sign-in is by e-mail.

## Configuration & integrations

Every variable is documented in [`.env.example`](.env.example). Only Supabase is required; each optional integration
reports itself as "not configured" and the app degrades gracefully.

| Integration        | Variables                                                                                   | Setup                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase           | `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`                       | Production: `supabase link` + `supabase db push`. Use the transaction pooler (port 6543) for `DATABASE_URL`. Enable the Phone provider and set Site URL / redirect URLs to your domain.                                          |
| SMS OTP (Eskiz)    | `SMS_PROVIDER=eskiz`, `ESKIZ_*`, `SUPABASE_AUTH_SMS_HOOK_SECRET`                            | In Supabase → Auth → Hooks, add a **Send SMS** HTTP hook to `https://<domain>/api/hooks/send-sms` and copy its secret. Messages are sent through Eskiz with the approved sender ID; signatures are verified (Standard Webhooks). |
| E-mail (Resend)    | `RESEND_API_KEY`, `EMAIL_FROM`                                                              | Verify the sending domain in Resend. Used for moderation decisions, payment receipts, listing expiry and account notices.                                                                                                        |
| Redis (Upstash)    | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                        | Create a Redis database (region close to your app). Without it, caching falls back to the Next.js cache and rate limiting to per-instance memory.                                                                                |
| Meilisearch        | `MEILISEARCH_HOST`, `MEILISEARCH_API_KEY`, `MEILISEARCH_INDEX`                              | Meilisearch Cloud or self-hosted (use an admin API key, server-side only). Run `pnpm search:reindex` or the admin "Rebuild index" button after the first deploy.                                                                 |
| Click              | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_MERCHANT_USER_ID`, `CLICK_SECRET_KEY`       | In the Click merchant cabinet set Prepare **and** Complete URLs to `https://<domain>/api/payments/click`.                                                                                                                        |
| Payme              | `PAYME_MERCHANT_ID`, `PAYME_KEY`, `PAYME_CHECKOUT_URL`                                      | In the Payme business cabinet set the endpoint to `https://<domain>/api/payments/payme` (account field `order_id`). Use `https://test.paycom.uz` + the test key for the sandbox.                                                 |
| Sentry             | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | The auth token is only needed at build time for source maps.                                                                                                                                                                     |
| PostHog            | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `POSTHOG_API_KEY`                    | Page views and product events (login, sign-up, listing draft/submit, checkout started, phone revealed, conversation started). Only the user id and role are sent.                                                                |
| Cron               | `CRON_SECRET`                                                                               | Vercel sends it automatically to `/api/cron/maintenance` (hourly expiry/cleanup, nightly re-index — see `vercel.json`). Elsewhere, call it with `Authorization: Bearer <secret>`.                                                |
| Cloudflare / proxy | `CLIENT_IP_HEADER`                                                                          | Behind Cloudflare set `cf-connecting-ip` and only accept origin traffic from Cloudflare. Default: `x-real-ip` on Vercel, otherwise the right-most `x-forwarded-for` hop.                                                         |

## Security model

Authorization is enforced in three layers, so a bug in one does not expose data:

1. **Proxy** (`src/proxy.ts`) — optimistic redirects for private areas and a real HTTP 404 for non-staff on `/admin`.
2. **Server** — every page, Server Action and Route Handler re-checks the session and role (`requireUser`,
   `requireStaff`, ownership checks); inputs are validated with Zod on the server.
3. **Database** — RLS on every table; column-level `SELECT`/`UPDATE` grants (listing contact phones, VINs and
   fingerprints are never readable through the Data API; profiles, conversations, payments and moderation data are
   limited by RLS to their owners or staff); guard triggers that sanitise protected columns on insert and enforce the
   listing status workflow; security-definer helpers for role checks, counters and duplicate-image search (phone
   numbers are only revealed by a rate-limited server action); storage policies restricting uploads to the owner's
   folder.

Also: per-account + per-IP rate limits (OTP, login, sign-up, messages, uploads, reports), signed webhooks (Supabase
hook, Click MD5 sign, Payme Basic auth), uploads re-encoded with Sharp (metadata/GPS stripped, MIME and size
checked), duplicate-photo detection (64-bit dHash), listing fingerprints, banned words and contact-in-text checks,
open-redirect protection, audit log of all staff actions, strict security headers. Secrets are server-only; the
service-role key is never sent to the browser.

## Testing

```bash
pnpm lint && pnpm typecheck && pnpm format:check
```

```bash
pnpm test
```

```bash
pnpm test:db
```

```bash
pnpm test:e2e
```

- `pnpm test` — unit and component tests (validation, formatting, payments protocols, webhooks, rate limiting,
  image pipeline, i18n key parity, UI components).
- `pnpm test:db` — database security suite against the local Supabase stack (RLS, column grants, guard triggers,
  storage policies). Requires `pnpm db:seed`.
- `pnpm test:e2e` — Playwright on desktop and a Pixel 7 profile: search, filters, listing lifecycle (create →
  moderate → publish → sell), chat, favourites, access control, security headers, mobile layout. Reuses a running
  `pnpm dev`; set `E2E_BASE_URL` to test another server and `E2E_RATE_LIMITS=1` against a production build.
- `pnpm storybook` — component explorer.

CI (`.github/workflows/ci.yml`) runs formatting, lint, types, schema drift check, unit tests, the production build
and Storybook build, then starts Supabase, Meilisearch and Redis to run the database suite and the full E2E suite
against `next start`.

## Deployment

**Vercel.** Import the repository, set the environment variables from `.env.example`, deploy. Crons from
`vercel.json` are picked up automatically. Apply migrations with `supabase db push` before deploying schema changes.

**Netlify.** `netlify.toml` builds with `pnpm build`; Netlify's Next.js runtime turns pages, Server Actions and
route handlers into functions and `src/proxy.ts` into middleware. Hourly maintenance and the nightly re-index run as
scheduled functions (`netlify/functions/`). Set the variables from `.env.example` in the Netlify UI (mark
`DATABASE_URL`, `CRON_SECRET`, `IP_HASH_SALT` and `SUPABASE_SERVICE_ROLE_KEY` as secret) plus
`CLIENT_IP_HEADER=x-nf-client-connection-ip`. Use Supabase's transaction pooler (port 6543) for `DATABASE_URL` and
put the database in the same region as the functions (Netlify default: US East / Ohio → Supabase `us-east-2`).
Function requests are capped at ~4.5 MB of binary data; the uploaders downscale photos in the browser to stay below it.

**Demo data on a hosted project.** `scripts/seed-hosted.ts` needs only the public URL and anon key: `users` writes SQL
for the demo accounts (run it in the SQL editor), `data` signs in as each demo owner, uploads the photos into their own
storage folders and writes the listings SQL. Give the admin/moderator accounts their own passwords on a public site.

**Docker.**

```bash
docker build -t autosavdo --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key> --build-arg NEXT_PUBLIC_SITE_URL=https://autosavdo.uz .
```

```bash
docker run -p 3000:3000 --env-file .env.production autosavdo
```

The image uses the standalone output, runs as a non-root user and has a health check. `NEXT_PUBLIC_*` values are
inlined at build time; server secrets are only read at runtime. `docker compose --profile app up --build` runs the
app together with Meilisearch and Redis.

### Notes

- With Partial Prerendering the static shell is streamed before request-time data, so a listing that disappears
  (pending, removed) renders the not-found page with `noindex` but an HTTP 200 status in production. Unknown routes
  and the admin area return a real 404.
- Adding a language: add it to `src/i18n/routing.ts`, create `messages/<locale>.json` with the same keys (the i18n
  test enforces parity) and add localized names to reference data if needed.
