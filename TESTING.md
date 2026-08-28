# DeliverFlow — Testing Strategy

This document describes the automated test suite: what's covered, why each layer is
shaped the way it is, and how to run everything. Read this before adding new tests —
the patterns here (factories, live-server harness, OTP-via-log) are meant to be
reused, not reinvented per file.

## Philosophy

- **Real dependencies, not mocks.** Every layer runs against a real MongoDB (an
  ephemeral in-memory replica set, via `mongodb-memory-server`) and, for
  integration/security/E2E, a really-running Next.js server. Nothing here mocks
  Mongoose, the HTTP layer, or the browser.
- **Never touches `deliverflow_dev`/prod.** Every suite creates its own throwaway
  database and, where relevant, its own isolated Next.js server instance and build
  output directory. You can run the full suite while your own `next dev` is open
  against your real dev database and neither will affect the other (see
  [Isolation from your dev server](#isolation-from-your-dev-server)).
- **Test through the same door real traffic uses.** Integration and security tests
  call the real HTTP API (`fetch`, not direct service-function calls) with real
  cookies. The E2E test drives a real browser against real rendered pages. Only the
  unit layer reaches into services directly, and only for the business-logic
  functions that don't require a request context (see below).
- **High-value tests only.** Every test exists to catch a specific, plausible
  failure — a broken transition rule, a leaked cross-tenant record, a bypassable
  lockout. Nothing here is testing framework plumbing or trivial getters.

## The four layers

| Layer | Tool | Talks to | What it proves |
|---|---|---|---|
| Unit | Vitest | Mongoose models + service functions, in-process | Business logic is correct in isolation: state machine rules, assignment eligibility, OTP hashing/lockout, tenant scoping, permission checks, invoice/payment math |
| Integration | Vitest + real `fetch` | A live `next dev` server (isolated DB) | The HTTP API works end-to-end: request → validation → service → response, for the real workflows (registration, orders, delivery execution, payments, invoices) |
| Security | Vitest + real `fetch` | Same live server | The API actively resists misuse: no session, wrong role, expired/forged tokens, cross-tenant access, malformed ids, illegal state transitions, replayed webhooks, OTP brute force |
| E2E | Playwright (Chromium) | A live **production build** (`next build && next start`, isolated DB) | The actual UI supports the one most important real-world journey, click by click, in a real browser |

Unit tests are fast (~15s for 57 tests) and should be the first thing you reach for
when testing a new business rule. Integration/security tests are slower (they boot a
real server) but catch wiring bugs unit tests can't (route gates, validation
schemas, cookie handling). E2E is slowest and narrowest by design — one deep,
realistic journey, not a combinatorial sweep of every screen.

## What's covered

**Unit** (`tests/unit/`, 57 tests)
- `orderStateMachine.test.js` — every legal/illegal status transition, optimistic
  concurrency (`expectedStatus`), assignment-on-transition, retry loop-back,
  terminal-state lockout.
- `deliveryAssignment.test.js` — first assignment vs. reassignment branching, retry
  dispatch, `maxRetryAttempts` enforcement, least-busy-first executive sorting.
- `deliveryExecutionAndOtp.test.js` — the ownership gate (can't touch another
  executive's or another tenant's delivery), status-skip protection, OTP hashing,
  wrong-code lockout after `OTP_MAX_ATTEMPTS`, expiry, resend cooldown.
- `tenantIsolation.test.js` — `getTenantId`'s SUPER_ADMIN special case, and the
  `tenantScope` Mongoose plugin actually throwing on unscoped queries/aggregates.
- `permissions.test.js` — `authorizeRoles`, and `assertStaffPermission`'s
  Owner-always-passes / Manager-gated-by-flag behavior.
- `invoiceAndPayment.test.js` — invoice auto-generation on delivery, idempotency,
  amount snapshotting, payment-status sync, COD collection rules.

**Integration** (`tests/integration/`, 49 tests)
- `auth.test.js` — registration (business + customer portal), login incl.
  multi-business disambiguation, logout (incl. refresh-token invalidation), refresh,
  `/me`.
- `customerAndOrderCreation.test.js` — customer CRUD validation/uniqueness, order
  creation math, sequential order numbers, search/filtering.
- `deliveryWorkflow.test.js` — the full happy path over HTTP: assign → start →
  arrive → OTP → photo/signature/GPS → complete → COD collection → invoice →
  dashboard → analytics.
- `failedDeliveryAndRetry.test.js` — reporting a failed attempt, retry dispatch
  (same/different executive), retry-limit and wrong-state rejection.
- `tenantIsolation.test.js` — cross-business 404s across orders/customers/staff/
  invoices, and that list endpoints never leak another tenant's rows.

**Security** (`tests/security/`, 29 tests)
- `unauthorizedAndRole.test.js` — every protected route with no cookie, a garbage
  cookie, a token signed with the wrong secret, wrong-role rejection (Customer,
  Delivery Executive, Owner all hitting surfaces that aren't theirs), an
  already-expired-but-correctly-signed token, and a suspended user's still-valid
  token being rejected on the very next request.
- `crossBusinessAndInvalidIds.test.js` — malformed/garbage/SQL-injection-shaped ids
  never 500 (always 404), a forged JWT `businessId` claim is ignored in favor of the
  DB-loaded user's real tenant, and a Super Admin suspending a business immediately
  cuts off that business's already-logged-in owner.
- `invalidStatusTransitions.test.js` — the same illegal-transition guarantees as the
  unit layer, re-verified at the HTTP boundary (plus role gating on the endpoint
  itself).
- `duplicatePaymentCallback.test.js` — a forged/bad-signature webhook is rejected;
  a validly-signed Razorpay `payment.captured` event is applied exactly once even
  when the exact same webhook is replayed (Razorpay's own retry behavior); a late
  `payment.failed` event can never downgrade an already-settled payment.
- `otpBruteForce.test.js` — malformed codes don't even count as an attempt; 5 wrong
  guesses lock the code out; the lockout applies even to the *correct* code once the
  budget is spent (no lucky-last-guess bypass); resend is itself rate-limited.

**E2E** (`tests/e2e/goldenPath.spec.js`, 1 test, 10 steps)

One continuous journey, driven through the real UI:

> Business Owner registers → creates a customer → creates an order → creates a
> delivery executive → assigns the order → **Delivery Executive** logs in → sees the
> assignment → starts the delivery → marks arrival → verifies the OTP → draws a
> signature (canvas) → captures a photo (file input) → captures GPS (mocked browser
> geolocation) → completes the delivery → **Business Owner** logs back in → views the
> completed order and its payment status → views the auto-generated invoice → views
> analytics.

## How the tricky parts are tested

- **OTP delivery.** The app has no real SMS provider configured for local/test use
  (Twilio is unimplemented — see `.env.example`); it falls back to logging
  `[DEV SMS] to <phone>: ... OTP is <code>` server-side. Integration/security/E2E
  tests capture the live server's stdout to a file and tail it
  (`tests/setup/otpLogReader.js`) to recover the code a real SMS gateway would have
  delivered — this is the same signal a real customer would receive, just read from
  a log instead of a phone.
- **Payment gateway.** Nothing in the suite calls the real Razorpay API — no test
  should ever need real payment credentials or a network dependency on a third
  party. `initiateOnlinePayment`/`verifyOnlinePayment` (which do call Razorpay) are
  intentionally **not** exercised. What *is* fully covered offline: the webhook
  handler's signature verification and idempotency (pure HMAC crypto against a
  dummy `RAZORPAY_WEBHOOK_SECRET` the tests control) and Cash-on-Delivery collection
  (no gateway involved at all).
- **Signature capture** is a raw `<canvas>` driven by pointer events — Playwright
  simulates a real mouse drag (`page.mouse.move/down/move/up`) rather than any
  `fill`-style shortcut, since there's no input element to target.
- **Photo capture** is a real (visually hidden) `<input type="file">` — driven with
  `setInputFiles` against an in-memory PNG buffer, no file needed on disk.
- **GPS capture** uses the actual browser Geolocation API, mocked via Playwright's
  `context.grantPermissions(['geolocation'])` + `context.setGeolocation(...)`.
- **Super Admin.** There's deliberately no public registration endpoint for this
  role (by design — see `scripts/create-super-admin.js`'s own comment). The one
  security test that needs one (`crossBusinessAndInvalidIds.test.js`) bootstraps it
  the same way that script does — a direct MongoDB write — then does everything else
  through the real `/api/v1/auth/login` and platform-admin API.

## Isolation from your dev server

Every suite spins up its own **in-memory MongoDB** (`mongodb-memory-server`, a real
`mongod` binary, not a mock) and, for integration/security/E2E, its own **Next.js
server process** on a dedicated port:

| Suite | Port | Build dir (`NEXT_TEST_DIST_DIR`) | Database |
|---|---|---|---|
| Integration/Security | 3399 | `.next-test-integration` | fresh in-memory replica set |
| E2E | 3499 | `.next-test-e2e` | fresh in-memory replica set |

Next.js normally refuses to run two `next dev` instances against the same project
directory (a lock file under `<distDir>/lock`) — the isolated `NEXT_TEST_DIST_DIR`
(wired up in `next.config.mjs`, opt-in and unset in every normal `dev`/`build`/
`start` invocation) gives each test server its own lock, build cache, and dev-server
state, so a test run can happen **while you have your own `next dev` open** against
your real `deliverflow_dev` database on port 3000, with zero interference in either
direction. Nothing here ever reads `MONGODB_URI` from `.env.local`.

The E2E suite specifically runs against a **production build**
(`next build && next start`), not `next dev`. An earlier version ran against `next
dev` and was flaky: a single long journey touches dozens of distinct routes exactly
once each, and Turbopack's on-demand per-route compilation (each first visit costing
anywhere from ~1s to 5s+) occasionally stacked up past reasonable timeouts. A
production build pays that cost once, up front, in setup — the actual test run is
now consistently under 15 seconds.

## Running the tests

```bash
# Unit — fast, no server, run this constantly while working on business logic
npm run test:unit
npm run test:unit:watch      # watch mode

# Integration + Security — boots a real (isolated) next dev server, ~2 min
npm run test:integration

# Both of the above
npm test

# End-to-end — builds a production bundle first, then runs a real browser, ~1 min
npm run test:e2e
npm run test:e2e:ui          # Playwright's interactive UI mode, for debugging

# Everything
npm run test:unit && npm run test:integration && npm run test:e2e
```

No setup is required beyond `npm install` (and, the first time, Playwright's browser
binary: `npx playwright install chromium`) — every database and server is created
and torn down automatically per run. Nothing needs to be running beforehand, and
nothing is left running afterward (verified: server processes and their ports are
fully torn down, including on test failure, and the process tree is killed, not just
signaled, on Windows).

Run a single file:

```bash
npx vitest run --config vitest.unit.config.js tests/unit/orderStateMachine.test.js
npx vitest run --config vitest.integration.config.js tests/security/otpBruteForce.test.js
npx playwright test tests/e2e/goldenPath.spec.js
```

## Directory layout

```
tests/
  setup/                    # shared across unit + integration + e2e
    envFile.js              # writes/reads the JSON handoff file a globalSetup
                             #   produces and a setupFiles entry consumes —
                             #   the mechanism that gets a dynamically-chosen
                             #   Mongo URI into process.env before any test
                             #   file's own imports evaluate server/config/env.js
    testEnvValues.js        # the shared (fake, obviously-test-only) secrets
    globalSetup.unit.js      # starts the unit suite's in-memory MongoDB
    globalSetup.integration.js # + boots the integration/security next dev server
    otpLogReader.js          # tails a captured server log for "[DEV SMS] ..."
    db.js, factories.js      # unit-test DB helpers + fixture builders (call
                             #   real service functions directly, in-process)
  unit/*.test.js
  integration/
    helpers/
      apiClient.js           # fetch + per-session cookie jar
      scenarios.js            # fixture builders — call the real HTTP API
      serverLog.js             # OTP reader bound to the integration server's log
    *.test.js
  security/
    helpers/
      tokens.js                # hand-mint JWTs (signature/expiry attacks)
      directDb.js               # direct DB access ONLY for preconditions the
                                #   API can't reach in a test env (a payment
                                #   "awaiting" a gateway order id; bootstrapping
                                #   a Super Admin) — never for the assertions
                                #   themselves
    *.test.js
  e2e/
    globalSetup.js             # builds + starts the isolated production server
    helpers/serverLog.js
    goldenPath.spec.js
vitest.unit.config.js
vitest.integration.config.js   # also covers tests/security/**
playwright.config.js
```

## A bug this suite found and fixed

Writing the E2E test surfaced a real bug, not a test-authoring issue:
`src/lib/hooks/useListQueryState.js` (the URL-synced filter/sort/page state shared
by every list page — Orders, Customers, Delivery Staff, …) called `router.replace()`
**inside** a `setValues` state-updater function. That runs the router update during
React's render phase for the calling component, which React warns about ("Cannot
update a component while rendering a different component") and which, concretely,
could leave the Next.js router unable to process the *next* navigation — observed as
a `<Link>` click on the Orders list doing nothing at all, no error, right after a
filter/page change on that same page. Fixed by moving the `router.replace()` call
into its own `useEffect` keyed on the state it's syncing, which is also the more
idiomatic placement for a "synchronize with an external system" side effect. See the
comment in that file for the full explanation.

## Known gaps (deliberate, not oversights)

- **Online payment initiation/verification** (`initiateOnlinePayment`,
  `verifyOnlinePayment`) is untested — both call the real Razorpay REST API, which
  no automated test should depend on. The webhook path (the actually
  security-sensitive half — see `duplicatePaymentCallback.test.js`) is fully
  covered offline.
- **Business Manager accounts** have no self-service creation path in the app (by
  design), so integration/security tests exercising a Manager use the unit-layer
  factory (`tests/setup/factories.js`'s `createTestManager`, a direct DB write) —
  the same thing the app's own onboarding would eventually need a real "invite a
  manager" feature to do.
- **Analytics/dashboard correctness** (the actual numbers) isn't asserted beyond
  "the endpoint responds and the page renders" — those are read-only aggregations
  over data every other test already establishes is correct; testing the aggregation
  math itself would be duplicating coverage without catching a new class of bug.
