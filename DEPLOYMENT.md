# DeliverFlow — Production Deployment

How to take DeliverFlow from local development to a live, secure, maintainable
production deployment — no Docker, no Kubernetes, no infrastructure beyond
what the app actually needs.

## Architecture: which services, and why

One Next.js (App Router) app is both the frontend and the backend (Route
Handlers under `/api/v1/*` — see PROGRESS.md's architecture notes). That
shape drives everything below: there's no separate API server to host, no
CORS to configure, no service mesh to wire up.

| Concern | Service | Why this one |
|---|---|---|
| Hosting / compute | **Vercel** | Built for Next.js App Router specifically (Route Handlers, `proxy.js`, image/font optimization all work with zero config). Free per-PR preview deployments double as staging. No servers to patch or scale by hand. |
| Database | **MongoDB Atlas** | Managed replica set — required, not optional: `withOptionalTransaction` (`db.js`) needs a real replica set for the transactional order-status writes; a standalone `mongod` silently falls back to non-transactional mode. Atlas gives point-in-time/continuous backups, connection-string TLS, and IP allowlisting out of the box. |
| Delivery photos / signatures | **Cloudinary** | Already fully implemented (`storage.service.js`) — private (`authenticated`-type) uploads, served only via freshly-signed URLs that expire, never a public path. Swapping to S3 would mean re-doing working, tested code for no functional gain. |
| Payments | **Razorpay** | Already fully implemented (`payment.service.js`, `utils/razorpay.js`) — signature-verified webhooks, idempotent event handling, server-side amount verification. India-first gateway, matches the target market (local delivery businesses). |
| AI | **Anthropic API** | Already implemented (`anthropicClient.js`) for AI-assisted complaint classification. Optional at runtime — the feature degrades gracefully without a key. |
| Source control / CI | **GitHub + GitHub Actions** | Vercel's GitHub integration is how preview/production deploys are triggered; Actions runs lint/test/build on every PR before anything reaches Vercel. |

### Where AWS is *not* used, on purpose

The brief explicitly asks for AWS only where it earns its place. Vercel
(hosting + edge network + TLS + CDN), Atlas (database), and Cloudinary
(object storage) already cover compute, data, and files end to end — adding
S3, CloudFront, RDS, or Route 53 on top would duplicate something already
solved, just to look more "enterprise." Two narrow, genuinely optional spots
where AWS could earn its keep *later*, not required now:

- **SES**, only if/when a real SMS/Email provider is wired into
  `notification.service.js`'s `dispatchOtpSms`/`dispatchOtpEmail` stubs (see
  [Notifications](#notifications-current-state) below) — SES is cheap at
  volume, but Twilio/Resend/SendGrid are equally valid and this app has no
  provider chosen yet.
- **Route 53**, only if the domain registrar itself needs to move — Vercel's
  own domain UI (or the current registrar) handles DNS fine otherwise.

Neither is set up here. Don't add them speculatively.

### Notifications: current state

The in-app notification center (bell icon, `/notifications`) is fully
implemented and needs no external provider — it's just database rows. What's
**not** implemented is real SMS/Email delivery: `dispatchOtpSms`/
`dispatchOtpEmail` (`notification.service.js`) are stand-ins with no
credentials configured anywhere. As of this deployment pass:

- **Development/test**: prints `[DEV SMS] to <phone>: ... OTP is <code>` to
  the server console (this is also how the automated test suite recovers the
  OTP — see TESTING.md).
- **Production**: prints a redacted warning (`No SMS provider configured —
  OTP for <phone> was not delivered`) instead — the raw code is never written
  to production logs, so it can't leak to anyone with log access. **This
  means the OTP delivery flow does not reach a real customer yet in
  production** — the delivery executive and business owner/manager can still
  see the live code in the app (`OrderDetail`), so the feature isn't broken,
  just not yet wired to a real channel. Wiring one (Twilio/Resend/SES/etc.)
  is a follow-up task, not part of this deployment pass — it's a feature
  addition, not infrastructure.

## Environment variables

See `.env.example` for the complete, documented list — copy it to
`.env.local` for local dev; in production these are set as **Vercel
Environment Variables** (Project Settings → Environment Variables), never
committed. Summary by category:

- **App**: `NODE_ENV`, `NEXT_PUBLIC_APP_URL` (the only `NEXT_PUBLIC_*`
  variable — genuinely safe to expose, it's just the app's own origin, used
  for things like building absolute webhook URLs in docs/config).
- **MongoDB**: `MONGODB_URI`, `MONGODB_MAX_POOL_SIZE`.
- **Auth**: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`,
  `JWT_REFRESH_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `COOKIE_DOMAIN`,
  `CSRF_SECRET`.
- **Storage**: `CLOUDINARY_URL`.
- **Payments**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
  `RAZORPAY_WEBHOOK_SECRET`.
- **AI**: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`.
- **Logging**: `LOG_LEVEL`.

Every one of these except `NEXT_PUBLIC_APP_URL` is read only in
`src/server/**` — nothing under `src/server/` is ever imported into a client
component (an existing, enforced architectural rule — see PROGRESS.md), so
none of these values ship to the browser. `src/server/config/env.js`
zod-validates all of them at process start; a missing/malformed required
value crashes boot immediately with a clear message instead of failing
mysteriously later.

**Never commit `.env.local`** — it's gitignored (`.gitignore`: `.env*` /
`!.env.example`). Double-check `git status` before any commit that touches
env-adjacent files.

## MongoDB (Atlas) setup

1. Create a free account at [mongodb.com/atlas](https://www.mongodb.com/atlas)
   (or your existing org) and create a project for DeliverFlow.
2. **Create a cluster** — M10 or above for a real production workload (M0's
   free tier works for a low-traffic pilot but has a hard 512-connection
   cap and no dedicated resources). Pick a region close to your users/Vercel
   deployment region to minimize latency.
3. **Database user**: create one with a strong, generated password, scoped
   to `readWrite` on the `deliverflow_prod` database only — not an
   Atlas-admin account. Rotate this credential if it's ever shared insecurely.
4. **Network access**: Atlas defaults to no access. For Vercel serverless
   functions (no fixed IP range), the practical options are:
   - Allow `0.0.0.0/0` (all IPs) and rely on the strong DB user
     credential + TLS (Atlas connections are TLS by default) as the actual
     access control — this is Atlas's own documented recommendation for
     serverless platforms without static egress IPs.
   - Or use [Vercel's MongoDB Atlas integration](https://vercel.com/integrations/mongodb-atlas-integration)
     if you want tighter, managed network peering.
5. **Connection string**: Atlas → Database → Connect → "Drivers" → copy the
   `mongodb+srv://...` URI, substitute the real password, and append the
   database name: `mongodb+srv://user:pass@cluster.mongodb.net/deliverflow_prod?retryWrites=true&w=majority`.
   Set this as `MONGODB_URI` in Vercel.
6. **Separate databases per environment** — never point a preview
   deployment's `MONGODB_URI` at the same database as production. A
   reasonable split: `deliverflow_prod` (Production env var),
   `deliverflow_preview` (Preview env var) — Vercel supports per-environment
   values for the same variable name (see [Vercel deployment](#vercel-deployment)).

### Connection pooling

`src/server/config/db.js` caches one Mongoose connection per process
(`globalThis`-scoped) across hot reloads and serverless invocations, so a
warm Lambda instance reuses its connection instead of reconnecting per
request. `maxPoolSize` (default 10, `MONGODB_MAX_POOL_SIZE`) caps how many
sockets *each* instance opens — since Vercel can run many concurrent
instances, the real limit to watch is `MONGODB_MAX_POOL_SIZE × concurrent
instances` against your Atlas tier's connection cap (512 on M0). Start at the
default; raise it only if you've checked that headroom.

### Indexes

Every tenant-owned collection leads its compound indexes with `businessId`
(enforced convention — see each `*.model.js`), and the `tenantScope`
Mongoose plugin throws if any query on a tenant-scoped model omits
`businessId` from its filter, catching an unindexed/unscoped query at
development time rather than as a slow surprise in production. Indexes are
declared in code (`schema.index(...)` calls throughout `src/server/models/`)
and are created automatically by Mongoose on first connection — no separate
migration step. For a cluster receiving real production traffic, review
`Atlas → Performance Advisor` after a week or two of real usage; it will
flag any query pattern the existing indexes don't cover.

### Query performance

The codebase deliberately favors plain, indexed `find`/`countDocuments`
queries over aggregation pipelines outside of `dashboard.service.js`/
`analytics.service.js` (see PROGRESS.md's Order Management notes) — easier
to reason about and to index correctly. No action needed here beyond the
Performance Advisor review above once real traffic exists.

### Backup strategy

- **M10+**: enable Atlas's Cloud Backup (continuous, point-in-time
  restore) — Atlas UI → Backup → enable, no app changes needed.
- **M0 (free tier)**: no built-in backup; schedule `mongodump` against the
  connection string on a cron (e.g. a scheduled GitHub Action, or a small
  cron job wherever you already run one) and store the archive somewhere
  durable (Cloudinary raw upload, an S3 bucket, etc.) — DeliverFlow itself
  intentionally has no built-in backup job; this is standard ops hygiene
  independent of the app.
- `AuditLog` (compliance trail — every business/payment/status-changing
  action) is **immutable and never expires** by design (`AuditLog.model.js`
  refuses updates/deletes at the schema level). `ErrorLog` has a 30-day TTL
  index — it's operational, not a compliance record, so it doesn't need
  backing up beyond the DB backup above.

### Production access restrictions

- The Atlas database user's password is a Vercel Environment Variable only —
  never in a client bundle, never logged (`handleApiError.js` only logs the
  error message/stack server-side, and hides internals from the client
  response outside development).
- No route or service ever accepts a client-supplied `businessId` for
  scoping a query — `getTenantId(user)` (`server/utils/tenant.js`) derives it
  only from the authenticated, DB-loaded user, never from request
  body/query/params (see PROGRESS.md's multi-tenancy section for the three
  redundant enforcement layers).

## Environment separation (dev vs. production)

Already structured for this, not something this pass had to introduce:

- `src/server/config/env.js` validates `NODE_ENV` as one of
  `development | test | production` and every secret/URL at boot.
- `authCookies.js` sets the cookie `Secure` flag from
  `env.NODE_ENV === "production"` — cookies are secure-only in production,
  work over plain `http://localhost` in dev.
- `storage.service.js` picks Cloudinary vs. a local-disk dev fallback based
  on whether `CLOUDINARY_URL` is set, and now warns (not silently succeeds)
  if that's still unset while `NODE_ENV=production`.
- `handleApiError.js` sends the real error message to the client only in
  development; production gets a generic "Something went wrong" while the
  full error + stack is still logged server-side and persisted to
  `ErrorLog` for `/super-admin/health` to surface.
- `next.config.mjs` disables the `X-Powered-By` header and adds baseline
  security headers (`X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) —
  applied in both dev and prod (harmless in dev; HSTS is a no-op over plain
  HTTP). `Permissions-Policy` explicitly keeps `geolocation=(self)` allowed
  — GPS proof-of-delivery capture and live tracking depend on it — while
  disabling the unused `camera`/`microphone` browser APIs (photo capture
  uses a native file-picker `capture` attribute, not in-page camera access,
  so it's unaffected).

## API routes, auth, CORS

- All routes live under `/api/v1/*`, versioned, REST, uniform
  `{success, data, meta}` / `{success:false, error:{code,message,details}}`
  envelope (`apiResponse.js`).
- Auth is JWT-in-httpOnly-cookie (`df_access_token` / `df_refresh_token`),
  never `localStorage` — see PROGRESS.md's auth section for the full
  rationale and the `authenticate → resolveTenant → authorizeRole →
  authorizeOwnership → validateRequest` middleware chain.
- **CORS is not configured, and doesn't need to be** — the frontend and API
  are the same Next.js app on the same origin (`src/lib/axios.js` uses a
  relative `/api/v1` base URL). If a separate client (a future mobile app)
  needs the API later, add `Access-Control-Allow-Origin` scoped to that
  client's real origin — never `*` — on just the routes it needs, via
  `next.config.mjs`'s `headers()`; nothing needs that today.

## File storage (production)

Photos, signatures: fully covered by the existing Cloudinary integration
(`storage.service.js`) — set `CLOUDINARY_URL` in Vercel and it just works,
no code changes. Private by default (`type: "authenticated"`), served only
via signed URLs minted fresh per request and never a permanently-public
link — "someone guesses the URL" does not grant access.

**Do not deploy to production without `CLOUDINARY_URL` set** — without it,
the app still runs (by design, for local dev/CI), but silently falls back to
writing under `.local-storage/` on the serverless function's ephemeral
filesystem, which is wiped on every cold start/redeploy. You'll get a
console warning in the function logs (`[storage.service] CLOUDINARY_URL is
not set in production...`) if this happens — treat that warning as a
blocker, not a curiosity.

Business logos: `Business.logoUrl` (`business.validation.js`) is a plain URL
field a business owner pastes in — not uploaded through this app's own
pipeline. Host it wherever's convenient (a Cloudinary unsigned/public asset,
any CDN); DeliverFlow just stores and renders the URL. No infrastructure
change needed for this.

Cloudinary account setup: create a free/paid account at
[cloudinary.com](https://cloudinary.com), grab the API Environment variable
from the dashboard (Settings → API Keys → "API Environment variable" — the
exact `cloudinary://key:secret@cloud_name` string), set it as `CLOUDINARY_URL`.

## Payment configuration (Razorpay)

1. Create a [Razorpay](https://razorpay.com) account; use **test-mode** keys
   until you're ready to accept real payments, then switch to live-mode keys
   (same env var names, different values).
2. `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`: Dashboard → Settings → API Keys.
3. **Webhook**: Dashboard → Settings → Webhooks → Add New Webhook →
   `https://<your-domain>/api/v1/webhooks/razorpay`, subscribe to at least
   `payment.captured` and `payment.failed`. Razorpay issues a webhook-specific
   secret at this step — that's `RAZORPAY_WEBHOOK_SECRET` (distinct from
   `RAZORPAY_KEY_SECRET`, used only for HMAC-verifying webhook deliveries).
4. Already implemented and tested (`payment.service.js`,
   `duplicatePaymentCallback.test.js`), no further work needed:
   - **Authenticity**: the webhook signature is verified over the *raw*
     request bytes (`request.text()`, not `.json()`) before anything is
     trusted — an unsigned/forged event is rejected outright.
   - **Idempotency**: a single atomic `findOneAndUpdate` conditioned on
     `transactions.eventId` not already present — Razorpay's own retries
     (it retries webhook delivery until it gets a 2xx) are safe no-ops.
   - **Never trusts the frontend**: `verifyOnlinePayment` re-checks the
     checkout signature *and* makes a live server-to-server call to
     Razorpay's Payments API to confirm `captured` status and the exact
     paid amount — a client claiming "success" is never sufficient on its
     own.
   - **Transaction/reference IDs**: every state change appends to
     `Payment.transactions[]` (gateway order id, payment id, event id,
     amount, source) — a full audit trail per payment, separate from the
     platform-wide `AuditLog`.
   - **Failed payments**: `payment.failed` is only ever applied from the
     webhook (never a client-reported cancel/dismiss) and can never
     downgrade an already-`PAID` payment (`status: {$ne: PAID}` guard).

## AI configuration (Anthropic)

1. Get an API key from the [Anthropic Console](https://console.anthropic.com/settings/keys).
2. Set `ANTHROPIC_API_KEY` in Vercel; `ANTHROPIC_MODEL` defaults to
   `claude-opus-5` and can be overridden per-environment if you want a
   cheaper/faster model for previews vs. production.
3. Already optional-by-design (`anthropicClient.js`, `isAiConfigured()`) —
   unset means the AI Analysis section shows "unavailable" and the rest of
   complaint logging is unaffected. No further wiring needed.

## Local production build

Before deploying, confirm the production build works exactly as Vercel will
run it:

```bash
npm ci
npm run lint
npm run build
npm run start          # serves the production build on :3000
```

`npm run build`/`next build` runs with `NODE_ENV=production` regardless of
`.env.local`'s value, so `env.js`'s validation and every production-only
code path above (secure cookies, generic error messages, storage warning)
are exercised for real — a clean local build is a meaningful signal that
Vercel's build will also succeed, not just a formality. This project's own
E2E suite (`npm run test:e2e`, see TESTING.md) also builds and runs a real
production bundle, in complete isolation from your dev database.

## Vercel deployment

### 1. GitHub repository setup

Push this repo to GitHub if it isn't already (`git remote add origin ...`,
`git push -u origin main`). Vercel deploys from a GitHub repo, not a local
folder, so this has to exist first.

### 2. Vercel project creation

- [vercel.com](https://vercel.com) → New Project → import the GitHub repo.
- Framework preset: Next.js (auto-detected).
- Build command / output: leave the Next.js defaults (`next build`, `.next`)
  — nothing custom is needed.
- Root directory: leave as `.` (repo root) unless this repo is nested in a
  monorepo.

### 3. Required environment variables

In Project Settings → Environment Variables, add every variable from
`.env.example` with real values, scoped per-environment (Vercel lets you set
different values — or leave a variable unset — for **Production**,
**Preview**, and **Development**):

- **Production**: real `MONGODB_URI` (production DB), real
  `CLOUDINARY_URL`, real Razorpay **live** keys once ready to accept real
  money (test keys until then), real `ANTHROPIC_API_KEY`, freshly-generated
  `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`/`CSRF_SECRET`
  (`openssl rand -base64 48` each — **do not reuse your local `.env.local`
  secrets in production**), `NEXT_PUBLIC_APP_URL` set to your real
  production domain.
- **Preview**: a separate `MONGODB_URI` (a preview/staging database, never
  production's), Razorpay **test** keys, `NEXT_PUBLIC_APP_URL` can be left
  unset — Vercel provides a unique preview URL per deployment automatically,
  and this variable is only used for building things like webhook doc
  strings, not for routing.
- Leave `RAZORPAY_*`/`ANTHROPIC_API_KEY`/`CLOUDINARY_URL` unset in Preview if
  you'd rather previews run with those features gracefully degraded
  (payments "not configured", AI "unavailable", storage falls back to
  local-disk for that ephemeral preview instance) — all three are
  already designed to degrade rather than crash.

### 4. Production build configuration

Nothing beyond the above — `next.config.mjs` has no custom `output` mode
(Vercel's own build pipeline handles the Next.js App Router natively; the
`output: "standalone"` some self-hosted setups use is specifically for
non-Vercel hosts and isn't needed here). The one pre-existing environment
knob (`NEXT_TEST_DIST_DIR`) only activates for this project's own test
harness and is never set in a real Vercel build.

### 5. Domain configuration

Project Settings → Domains → add your custom domain, follow Vercel's DNS
instructions (either delegate the domain's nameservers to Vercel, or add the
specific `A`/`CNAME` records it shows you at your existing registrar). TLS
is automatic (Vercel provisions and renews the certificate). After the
domain is live, update `NEXT_PUBLIC_APP_URL` (Production) to match and
redeploy, then update the Razorpay webhook URL to point at the real domain
if it was set up against a `*.vercel.app` URL initially.

### 6. Deployment process

Once the GitHub repo is connected, deployment is push-triggered — no manual
`vercel deploy` needed for normal work:

- Push to the production branch (`main`) → Vercel builds and deploys to
  Production automatically.
- Push to any other branch, or open a PR → Vercel builds a **Preview**
  deployment with its own unique URL, using the Preview-scoped env vars.

### 7. Preview deployments

Every PR gets a real, isolated, shareable URL — the same build pipeline as
production, pointed at Preview env vars (a separate database, test payment
keys). This is the de facto staging environment: review a PR by clicking
its Vercel preview link, not just reading the diff.

### 8. Production deployments

A push/merge to `main` deploys to production automatically once connected —
there is no separate manual "promote to production" step in this setup, and
this repo's CI (below) does not deploy on its own; it only verifies. If you
want a manual approval gate before production deploys, Vercel's dashboard
lets you disable auto-deploy-on-push for Production and redeploy a specific
build manually instead — not configured here by default, add it if your
team wants that extra step.

## GitHub Actions (CI)

`.github/workflows/ci.yml` runs on every push and pull request to
`main`/`master`:

- **lint** — `npm ci` + `npm run lint`.
- **test** — `npm ci` + `npm test` (unit + integration; each spins up its
  own throwaway in-memory MongoDB via `mongodb-memory-server`, so no real
  database or secrets are needed in CI — see TESTING.md).
- **build** — `npm ci` + `npm run build` with obviously-fake, CI-only env
  values (never real secrets) just to satisfy `env.js`'s schema validation,
  confirming the production build itself succeeds.

This workflow **verifies only — it never deploys**. Vercel's own GitHub
integration handles deployment (see above), which is what the brief means
by "do not automatically deploy production unless the architecture
explicitly requires it" — it doesn't here, since Vercel's native integration
already does the right thing (auto-preview on every branch, auto-production
on `main`) without this workflow needing to orchestrate it.

Playwright E2E (`npm run test:e2e`) is deliberately **not** in this
workflow — it needs a browser binary install and builds+boots a full
production server, meaningfully slower than unit/integration; run it
locally or add it as an optional, separate job later if the team wants PR
gating on the full golden-path journey too.

Nothing else to set up — no repository secrets are needed for this workflow
as written (the build step's env values are intentionally fake and inline,
not real credentials).

## Monitoring and logging

- **Application/API errors**: `handleApiError.js` catches every unhandled
  error in every route (`asyncHandler` wraps all of them), logs it
  server-side (`console.error` → captured in Vercel's function logs), and
  persists a sanitized copy to `ErrorLog` (message, truncated stack, method,
  path, status — 30-day TTL). View recent errors at `/super-admin/health`
  (Super-Admin-only UI) or query `ErrorLog` directly for anything older than
  what that page surfaces.
- **Vercel's own dashboard** (Observability tab) covers request-level
  metrics, function invocation counts/duration/cold-starts, and raw logs —
  no extra setup needed, it's there by default for any Vercel project.
- **Payment failures**: every Razorpay `payment.failed` webhook event is
  recorded in `Payment.transactions[]` and `AuditLog`, and triggers an
  in-app notification to the business's managers (`notifyPaymentFailed`) —
  visible without needing to dig through logs.
- **Database failures**: `GET /api/v1/health` (below) is the fast external
  check; `getPlatformHealth()` (`/api/v1/super-admin/health`) additionally
  reports the live Mongoose connection state and process uptime for a
  logged-in Super Admin.
- **Authentication failures**: wrong-password/expired-token/suspended-user
  rejections already return the correct 401/403 today; there is currently
  no dedicated login-attempt audit trail or rate limiting beyond what's
  built (OTP verification *is* rate-limited and DB-backed —
  `deliveryExecution.service.js`'s `OTP_MAX_ATTEMPTS` lockout — safe on
  serverless since it's not in-memory). If brute-force login protection
  becomes a real concern at your traffic level, Vercel's WAF / Attack
  Challenge Mode (Project Settings → Firewall) is the lowest-effort
  first line of defense that needs no app code changes; a proper
  DB-backed login lockout (mirroring the OTP pattern) would be a follow-up
  feature, not part of this deployment pass.
- **What's deliberately never logged**: passwords (only `passwordHash` ever
  touches the DB, never logged), JWT/CSRF secrets, Razorpay/Anthropic/
  Cloudinary credentials, and — as of this pass — the plaintext delivery
  OTP in production (`notification.service.js` now redacts it outside
  dev/test; see [Notifications](#notifications-current-state)). Error
  responses to the client never include the real error message or stack
  outside development (`handleApiError.js`), even though the full detail is
  still captured server-side for diagnosis.

## Health checks

`GET /api/v1/health` — public, unauthenticated, intentionally minimal:

```json
{ "success": true, "data": { "status": "ok", "db": "connected", "timestamp": "..." } }
```

Returns `503` with `{"success":false,"error":{"code":"DB_UNAVAILABLE",...}}`
if the database connection attempt fails, so an uptime monitor (Vercel's
own, UptimeRobot, Better Stack, etc.) can alert on database outages
specifically, not just "the app returned something." Deliberately reports
nothing beyond up/down + DB connectivity — no version strings, no internal
hostnames, no configuration state — matching the requirement that a health
endpoint not leak infrastructure details. Point whatever external monitor
you use at this URL.

For authenticated, richer diagnostics (recent error log, process uptime),
use `GET /api/v1/super-admin/health` (Super Admin only) or the
`/super-admin/health` page in the app.

## Troubleshooting

- **Build fails on Vercel with an env validation error** — a required
  variable (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
  `CSRF_SECRET`, `NEXT_PUBLIC_APP_URL`) is missing or too short for the
  environment you're building (Production vs. Preview each need their own
  values set). Check Project Settings → Environment Variables for the right
  scope.
- **Login works but the session doesn't persist / cookies don't stick** —
  usually a `COOKIE_DOMAIN` mismatch (leave it unset unless you're sharing
  the cookie across subdomains) or testing over plain `http://` against a
  custom domain in production (cookies are `Secure` in production —
  `localhost` is exempted by browsers, a real domain over `http://` is not).
- **Proof-of-delivery photos/signatures "disappear" after a redeploy** —
  `CLOUDINARY_URL` isn't set for that environment; check the function logs
  for the `[storage.service] CLOUDINARY_URL is not set in production...`
  warning and set it.
- **Razorpay webhook returns errors / payments never settle** —
  confirm the webhook URL in the Razorpay dashboard matches your real
  domain exactly (`https://<domain>/api/v1/webhooks/razorpay`), and that
  `RAZORPAY_WEBHOOK_SECRET` is the *webhook* secret from Settings → Webhooks,
  not `RAZORPAY_KEY_SECRET`. A signature mismatch is the #1 cause of "the
  webhook fires but nothing updates."
- **AI Analysis always shows "unavailable"** — `ANTHROPIC_API_KEY` unset for
  that environment; this is by design (non-fatal), just set the key if you
  want the feature live there.
- **A customer never receives their delivery OTP** — expected in production
  today; see [Notifications](#notifications-current-state) — no real
  SMS/Email provider is wired up yet. The delivery executive and
  business owner/manager can still see the live code in the app.
- **CI's build job fails but `npm run build` works locally** — usually a
  Node version mismatch (`package.json`'s `engines.node` requires `>=20.9.0`,
  same as Next.js itself; CI pins Node 22) or a dependency that installed
  differently — check `npm ci` (not `npm install`) locally to reproduce
  exactly what CI does.
- **Health check returns 503** — the database is unreachable: check Atlas's
  cluster status, that the current outbound IP is allowed (see
  [Network access](#mongodb-atlas-setup)), and that `MONGODB_URI`'s password
  hasn't been rotated without updating Vercel.

## Bootstrapping the first Super Admin

There's deliberately no public registration endpoint for `SUPER_ADMIN` (a
self-service path to the platform's most privileged role would be a standing
attack surface — see `scripts/create-super-admin.js`'s own comment). Run it
once per environment, against that environment's real `MONGODB_URI`:

```bash
MONGODB_URI="<production connection string>" \
  node scripts/create-super-admin.js --name="Your Name" --email=you@example.com
```

Run this from a trusted machine (or a one-off Vercel CLI / GitHub Actions
manual-dispatch job if you'd rather not run it locally) — never expose it as
an HTTP endpoint.
