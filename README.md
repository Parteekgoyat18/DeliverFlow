# DeliverFlow

**A multi-tenant delivery-operations SaaS for local businesses that run their own delivery staff.**

DeliverFlow is not a marketplace and not a demo CRUD app — it's the operational backbone a bakery, pharmacy, restaurant, grocery store, water supplier, or furniture store would actually run their delivery business on: orders, staff, live tracking, proof of delivery, payments, invoicing, and analytics, with strict multi-tenant isolation and role-based access enforced end-to-end.

---

## Table of contents

1. [Overview](#overview)
2. [The problem this solves](#the-problem-this-solves)
3. [Key features](#key-features)
4. [Architecture](#architecture)
5. [Technology stack](#technology-stack)
6. [User roles](#user-roles)
7. [Order lifecycle](#order-lifecycle)
8. [Proof-of-delivery workflow](#proof-of-delivery-workflow)
9. [Multi-tenancy](#multi-tenancy)
10. [Screenshots](#screenshots)
11. [Local setup](#local-setup)
12. [Environment variables](#environment-variables)
13. [Database setup](#database-setup)
14. [Testing](#testing)
15. [Docker](#docker)
16. [Deployment](#deployment)
17. [Security considerations](#security-considerations)
18. [Known limitations / roadmap](#known-limitations--roadmap)

---

## Overview

DeliverFlow gives a local business with its own delivery staff a single system to:

- Manage customers, delivery staff, and orders
- Assign and reassign orders to delivery executives
- Track deliveries live on a map
- Capture legally-meaningful proof of delivery (OTP + signature + photo + GPS)
- Collect payment — cash on delivery or online via Razorpay — and issue invoices
- Triage customer complaints, assisted by AI classification
- See the whole operation through an analytics dashboard
- Operate under strict role-based access, with a platform-level Super Admin able to oversee every tenant

Each business's data is completely isolated from every other business on the platform — this is not a shared marketplace where customers or orders cross business boundaries.

## The problem this solves

Local businesses that deliver their own orders (as opposed to using a third-party marketplace like a food-delivery app) typically run this with spreadsheets, WhatsApp, and phone calls: no enforced order lifecycle, no verifiable proof a delivery actually happened, no visibility into which executive is free right now, and no single source of truth for what was paid versus what's outstanding. DeliverFlow replaces that with a real system: every order state change is validated and recorded, every delivery is verified with a customer-confirmed OTP plus photo/signature/GPS evidence, and every business owner gets a live view of their operation instead of a group chat.

## Key features

- **Enforced order lifecycle** — a server-side state machine (`PENDING → ASSIGNED → OUT_FOR_DELIVERY → ARRIVED → OTP_VERIFIED → DELIVERED`, with a `DELIVERY_ATTEMPTED`/retry branch and `CANCELLED`) with a full timestamped, per-actor status history. Illegal transitions are rejected server-side regardless of what the UI shows.
- **Delivery assignment** — assign or reassign a pending/assigned order to an available delivery executive; an "available executives" view is sorted by current active-delivery load.
- **Proof of delivery** — customer-verified OTP (bcrypt-hashed, never exposed to the delivering executive's own view), a captured signature, a photo, and GPS coordinates, stored privately and served only via signed, time-limited URLs.
- **Live delivery tracking** — a rate-limited location feed and a live map view for owners/managers to see active deliveries in motion.
- **Delivery attempt & retry management** — failed-delivery reasons are recorded and an order can be rescheduled or reassigned without losing its history.
- **Payments** — cash-on-delivery collection and real Razorpay online payments, reconciled through a signature-verified, idempotent webhook so a retried delivery can never double-charge or double-credit.
- **Invoicing** — invoices are generated automatically on delivery completion and are viewable/downloadable/printable.
- **Analytics dashboard** — order volume, revenue, delivery performance, and failure-reason breakdowns.
- **In-app notifications & audit log** — every business gets its own notification center and an append-only, tamper-proof audit log of who did what and when.
- **AI-assisted complaint triage** — customer complaints are automatically classified by category, priority, and sentiment (Claude via the Anthropic API) to help managers prioritize what needs attention first — one bounded, structured call solving one real operational problem, deliberately not a general chatbot.
- **Super Admin platform console** — suspend/reinstate businesses, manage platform users, monitor system health, and review a platform-wide audit log, entirely separate from any tenant's own data.
- **Strict multi-tenant isolation and RBAC**, enforced server-side at every layer (see [Multi-tenancy](#multi-tenancy)).

## Architecture

One Next.js (App Router) application: React on the frontend, Next.js Route Handlers as the backend REST API (`/api/v1/*`). No separate Express server, no separate SPA, no BFF layer — the same repo, the same deploy, one process.

```mermaid
flowchart LR
    subgraph Client["Browser"]
        UI["React UI\n(App Router pages)"]
    end

    subgraph App["Next.js app (single deploy)"]
        Proxy["proxy.js\n(edge auth guard)"]
        API["Route Handlers\n/api/v1/*"]
        MW["authenticate -> resolveTenant\n-> authorizeRole -> validate"]
        SVC["Services\n(business logic, state machine)"]
    end

    DB[(MongoDB\nreplica set)]
    Storage[(Cloudinary\nsigned private URLs)]
    Razorpay[(Razorpay\npayments + webhook)]
    Anthropic[(Anthropic API\ncomplaint classification)]

    UI -->|fetch, httpOnly cookies| Proxy --> API --> MW --> SVC
    SVC --> DB
    SVC --> Storage
    SVC --> Razorpay
    SVC --> Anthropic
```

Folder structure:

```
src/app/               routing only — pages + api/v1/**/route.js
src/components/        reusable UI (dumb) + feature-scoped client components
src/context/           React Context (auth session, UI state)
src/lib/               client-safe shared utilities (axios instance, formatters, enum labels)
src/server/            ALL backend logic — never imported by client components
  controllers/*        (thin — most logic lives in services)
  services/*           business logic, one file per domain
  models/*              Mongoose schemas
  middleware/*          auth/tenant/role/validation composition
  validation/*           zod schemas
  errors/*                AppError hierarchy + the API error shaper
  utils/*                  jwt, password hashing, tenant resolution, query helpers
  config/*                  env validation, DB connection
  constants/*                enums shared by server code (and re-exported for the client via src/lib)
```

Request flow for a protected route: `authenticate → resolveTenant → authorizeRole → authorizeOwnership → validateRequest → service`. Every service method that touches tenant data takes `tenantId` as a required first argument, and a Mongoose `tenantScope` plugin throws if any query on a tenant-scoped model is built without a `businessId` filter — a coding mistake in a service fails loudly instead of silently leaking data.

## Technology stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router) | One app, one deploy, React + API routes together |
| UI | React 19, Tailwind CSS v4 | |
| Animation | Framer Motion | Used selectively — real feedback (OTP shake, stepper transitions), not decoration |
| Database | MongoDB + Mongoose 9 | Document model fits the domain (orders with embedded items/snapshots); replica-set transactions back the order-status write path |
| Validation | Zod 4 | Shared-shape validation on every request body/query |
| Auth | `jose` (JWT) + `bcryptjs` (password/OTP hashing) | httpOnly/Secure/SameSite=Strict cookies, not localStorage |
| File storage | Cloudinary | Private, signed URLs for proof-of-delivery photos/signatures |
| Payments | Razorpay (COD + online) | Signature-verified, idempotent webhook as the source of truth |
| AI | Anthropic API (`@anthropic-ai/sdk`) | One bounded classification call for complaint triage |
| Testing | Vitest, Playwright, `mongodb-memory-server` | Unit + integration + security + real-browser E2E, see [Testing](#testing) |

## User roles

| Role | Scope |
|---|---|
| **Super Admin** | Platform-wide, no business of their own. Suspends/reinstates businesses, manages platform users, monitors system health and the platform audit log. Cannot see any tenant's operational data. |
| **Business Owner** | Full control of their own business: customers, staff, orders, assignments, payments, invoices, settings, analytics, audit log. |
| **Business Manager** | Same operational surface as Owner, permission-gated per feature via the business's own Staff Permissions settings. |
| **Delivery Executive** | A mobile-first worklist scoped to their own assigned deliveries only — cannot reach any other tenant-wide endpoint. |
| **Customer** | Views their own order status/history and invoices. |

Role and tenant checks happen **server-side on every request** — the sidebar hiding a link is a convenience, not the enforcement.

## Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> ASSIGNED
    PENDING --> CANCELLED
    ASSIGNED --> OUT_FOR_DELIVERY
    ASSIGNED --> CANCELLED
    OUT_FOR_DELIVERY --> ARRIVED
    OUT_FOR_DELIVERY --> DELIVERY_ATTEMPTED
    OUT_FOR_DELIVERY --> CANCELLED
    ARRIVED --> OTP_VERIFIED
    ARRIVED --> DELIVERY_ATTEMPTED
    ARRIVED --> CANCELLED
    OTP_VERIFIED --> DELIVERED
    DELIVERY_ATTEMPTED --> ASSIGNED
    DELIVERY_ATTEMPTED --> OUT_FOR_DELIVERY
    DELIVERY_ATTEMPTED --> CANCELLED
    DELIVERED --> [*]
    CANCELLED --> [*]
```

The full transition graph lives in exactly one place (`src/server/constants/orderStatus.js`), and exactly one service function (`orderStateMachine.service.js`'s `changeOrderStatus`) is allowed to write `Order.status` — every status change and its `OrderStatusHistory` entry happen together in one transaction. An optional `expectedStatus` on the status-change request gives optimistic-concurrency protection: if the order moved on since the client last saw it, the change is rejected with a `409 STALE_STATUS` instead of silently overwriting a transition someone else already made.

## Proof-of-delivery workflow

1. Executive marks the order **Out for Delivery**, then **Arrived** on-site — arriving issues a fresh OTP to the customer.
2. Customer reads the OTP back to the executive; the executive enters it in the app. The OTP is bcrypt-hashed at rest and is **never exposed through the executive's own view** — only the manager-facing order detail can see it, so a correct OTP is real proof the executive is actually with the customer, not a formality either side could fake.
3. Executive captures a **signature** (canvas), a **photo**, and the device's **GPS coordinates**.
4. Order moves to **Delivered**. Every asset is stored privately in Cloudinary and served only through freshly-generated, short-lived signed URLs — never a public path.

## Multi-tenancy

Three independent, redundant layers, so a bug in any one of them doesn't mean a cross-tenant leak:

1. **`resolveTenant` middleware** sets `req` tenant context exactly once per request, derived only from the verified JWT — never from a client-supplied body/query/param.
2. **Every tenant-scoped service method requires `tenantId` as its first argument.** A record belonging to another business is simply invisible to a query built this way — a cross-tenant lookup returns `404`, not `403`, so existence isn't leaked either.
3. **A Mongoose `tenantScope` plugin throws** if any query against a tenant-scoped model is executed without a `businessId` filter — a backstop that catches a mistake in layers 1–2 at the database layer, loudly, in development and tests.

## Screenshots

> Add screenshots or a short screen-recording GIF here once the app is deployed — suggested set: the landing page, the business dashboard, the order detail/status timeline, the delivery-executive mobile view mid-delivery, the live tracking map, and the analytics dashboard.

```
docs/screenshots/
  landing.png
  dashboard.png
  order-detail.png
  delivery-executive-mobile.png
  live-tracking.png
  analytics.png
```

## Local setup

Requires Node.js ≥ 20.9 and a MongoDB instance (local `mongod` or Atlas).

```bash
git clone <this-repo-url>
cd Delivery-Management
npm install
cp .env.example .env.local   # fill in at least the JWT/CSRF secrets — see below
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The landing page is public; `/register` creates the first Business Owner account for a new tenant.

To create a platform-level Super Admin (not tied to any business):

```bash
npm run create-super-admin -- --name="..." --email=... --password=...
```

## Environment variables

See [`.env.example`](.env.example) for the full, documented template. Everything without a `NEXT_PUBLIC_` prefix is server-only and never reaches the browser bundle.

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | Yes | Connection string. A replica set is required in production for the transactional order-status writes; local dev works fine against a standalone `mongod` (transactions fall back to a sequential-write path). |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Yes | ≥32-char secrets for signing access/refresh tokens (`openssl rand -base64 48`). |
| `CSRF_SECRET` | Yes (validated at boot) | Provisioned for the double-submit-cookie hardening path; the current baseline relies on `SameSite=Strict` cookies (see [Security considerations](#security-considerations)). |
| `BCRYPT_SALT_ROUNDS` | No (default 12) | Password/OTP hashing cost. |
| `CLOUDINARY_URL` | Recommended | Proof-of-delivery photo/signature storage. Unset falls back to local disk — fine for dev, **not durable in production** (see [Deployment](#deployment)). |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional | Online payments. Unset means online payment initiation fails with a clear "not configured" error; cash-on-delivery works fully without it. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Optional | AI complaint classification. Unset means the AI analysis card shows "unavailable"; complaint logging still works normally. |
| `NEXT_PUBLIC_APP_URL` | Yes | The only client-exposed variable — used for absolute links (e.g. the Razorpay webhook target). |

## Database setup

MongoDB via Mongoose. No manual migration step — every model declares its own indexes, and Mongoose creates any missing ones on connect in development. For production, point `MONGODB_URI` at a **MongoDB Atlas replica set** (a standalone instance cannot run the transactional writes the order-status and payment paths use) and see [DEPLOYMENT.md](DEPLOYMENT.md) for indexing/backup guidance specific to Atlas.

## Testing

A four-layer suite — **unit**, **API/integration**, **security**, and a real-browser **E2E golden path** — all running against throwaway, in-memory MongoDB instances (`mongodb-memory-server`), never against a real dev/prod database. Full strategy and coverage breakdown: [TESTING.md](TESTING.md).

```bash
npm test              # unit + integration
npm run test:unit
npm run test:integration
npm run test:e2e       # Playwright, against a real production build
```

CI (`.github/workflows/ci.yml`) runs lint, the unit+integration suite, and a production build check on every push/PR.

## Docker

A `Dockerfile` (multi-stage, Next.js `standalone` output) and `docker-compose.yml` (app + MongoDB) are included for running the whole stack locally with one command, or deploying to a container host other than Vercel:

```bash
cp .env.example .env.docker   # fill in at least the JWT/CSRF secrets
docker compose up --build
```

This is a local/portability convenience, not the recommended production topology — see [Deployment](#deployment).

## Deployment

Recommended target: **Vercel + MongoDB Atlas**. Full walkthrough (environment variables, Atlas setup, Cloudinary/Razorpay/Anthropic configuration, CORS, health checks, monitoring, and a troubleshooting FAQ) is in [DEPLOYMENT.md](DEPLOYMENT.md) — read that before deploying anywhere, especially the file-storage note (`CLOUDINARY_URL` is required in production; the local-disk fallback does not persist across serverless deploys).

## Security considerations

- **Passwords & OTPs**: bcrypt, cost 12; both fields are `select: false` on their schemas as defense-in-depth on top of sanitized API responses.
- **Sessions**: JWT in httpOnly, `Secure` (production), `SameSite=Strict` cookies — never localStorage. Refresh tokens are single-use: every successful refresh rotates `refreshTokenVersion`, so a captured-and-replayed refresh token stops working the moment the legitimate client refreshes again.
- **Login throttling**: failed attempts are tracked per account; an account is temporarily locked after repeated failures. This is an application-level backstop, not a substitute for platform-level abuse protection (e.g. Vercel's Attack Challenge Mode) against distributed/IP-rotating attempts.
- **Multi-tenancy**: see [Multi-tenancy](#multi-tenancy) above — three independent enforcement layers.
- **Authorization**: every mutating or sensitive-read route is wrapped in `withRole`/`withPermission`; no route is gated only by client-side UI hiding.
- **File access**: proof-of-delivery assets are private in Cloudinary, served only via freshly-signed, short-lived URLs, generated only after a tenant/ownership-scoped lookup.
- **Payments**: the Razorpay webhook verifies the HMAC signature before trusting any payload field, applies events idempotently (a replayed webhook can't double-credit), and never trusts a client-reported amount over the server-computed order total.
- **Validation**: every request body/query is Zod-validated; string fields carry explicit length bounds.
- **Secrets**: `.env.example` ships placeholders only; `.env*` is gitignored; boot-time validation (`src/server/config/env.js`) fails fast on a missing/malformed secret rather than starting in a half-configured state.
- **Security headers**: `next.config.mjs` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, a restrictive `Permissions-Policy`, and HSTS.
- **Audit log**: append-only — no route or service exposes an update/delete on it, and the model itself throws on any attempted mutation of an existing entry, as a second, database-level backstop.

The [security test suite](TESTING.md) exercises tenant isolation, auth, and payment-webhook handling directly; nothing here is asserted without a test behind it.

## Known limitations / roadmap

In the interest of not overstating what exists:

- **No self-service Business Manager creation yet.** Business Settings' Staff Permissions tab configures what a Manager *can* do once one exists, but there's currently no UI/API for an Owner to create one — a natural next feature.
- **Read-heavy Mongoose queries aren't `.lean()`-optimized.** List/detail reads return fully-hydrated documents; a systematic `.lean()` pass on read-only queries (excluding find-then-mutate write paths) is a known, scoped-out performance opportunity.
- **Live tracking is poll-based**, not push (WebSocket/SSE) — a deliberate simplification; the tracking service's read/write shape doesn't need to change to add a push layer later.
- **Invoices are HTML-based** (browser print-to-PDF), not generated through a dedicated PDF library.
- **SMS/WhatsApp/push notification providers are not wired up** — in-app notifications are fully functional; OTP dispatch over a real SMS provider needs a Twilio-class integration (env vars are provisioned, unused).
- **Not every screen has interactive-browser (as opposed to API/SSR-level) test coverage** — see [TESTING.md](TESTING.md)'s "known gaps" for the current list.
