# DeliverFlow — Progress Log

Read this file first in any new chat about this project — it has the approved architecture, what's been built, what's been verified, and where to pick up.

## What DeliverFlow is

A production-quality multi-tenant SaaS delivery-operations platform for local businesses (bakeries, pharmacies, restaurants, grocery stores, water suppliers, furniture stores) that have their own delivery staff. **Not a marketplace** — each business owns its own customers/orders; DeliverFlow helps them manage orders, assign delivery staff, track deliveries, collect payments, and keep proof of delivery.

Roles: Super Admin, Business Owner, Business Manager, Delivery Executive, Customer — strict RBAC required.

Order lifecycle: `PENDING → ASSIGNED → OUT_FOR_DELIVERY → ARRIVED → OTP_VERIFIED → DELIVERED`, with an alternate `OUT_FOR_DELIVERY/ARRIVED → DELIVERY_ATTEMPTED → RETRY or CANCELLED` branch. Every transition is recorded with timestamp + actor.

Hard requirement: **multi-tenancy enforced server-side, never just in the frontend.** Business A must never reach Business B's data under any circumstance, even via a manipulated request.

## Approved architecture (summary)

Full rationale is in the plan doc the user approved; key decisions:

1. **One Next.js (App Router) app** — React is the frontend, Next.js Route Handlers are the backend. No separate Express server, no separate SPA. REST under `/api/v1/*` only — Server Actions deliberately not used for mutations (they don't version and can't be called from a future mobile app).
2. **New libraries beyond the stack spec, justified:** `zod` (input validation), `jose` (JWT, works in both Node and edge runtimes), `bcryptjs` (pure-JS bcrypt, no native build step — better for serverless).
3. **Folder structure:** `src/app/` = routing only (pages + `api/v1/**/route.js`), `src/components/` = dumb reusable UI, `src/modules/` = feature-scoped client code, `src/context/` = React Context, `src/server/` = ALL backend logic (`controllers/`, `services/`, `models/`, `middleware/`, `validation/`, `errors/`, `utils/`, `config/`, `constants/`) — never imported into client components, `src/lib/` = client-side shared utilities (Axios instance, formatters).
4. **Database (Mongoose):** `Business` (tenant), `User` (one collection for all roles incl. Delivery Executive — auth-critical fields only), `DeliveryStaffProfile` (operational fields, split out to keep `User` lean), `Customer` (business CRM record, distinct from `User`, optional `linkedUserId` for portal access), `Order`, `OrderStatusHistory` (immutable audit trail). Every tenant-owned collection carries `businessId` and leads its compound indexes with it.
   - Simplification flagged: one `User` = one business + one role for now (multi-business ownership = two accounts). Upgrade path is an additive `Membership` join collection later, not a redesign.
5. **API:** `/api/v1/*`, plural nouns, non-CRUD actions as sub-resources (`POST /orders/:id/status`), uniform envelope `{success, data, meta}` / `{success:false, error:{code,message,details}}`, standard status codes, `page`/`limit` pagination, `POST /orders/:id/status` takes optional `expectedStatus` for optimistic-concurrency safety.
6. **Auth:** JWT in httpOnly/Secure/SameSite=Strict cookies (not localStorage — XSS risk), CSRF via double-submit cookie. 15-min access token / 30-day rotating refresh token, invalidated via `User.refreshTokenVersion` bump. `bcryptjs` cost 12. Email is unique **per business**, not globally — login has a disambiguation step if the same email matches accounts at multiple businesses. Middleware chain per request: `authenticate → resolveTenant → authorizeRole → authorizeOwnership → validateRequest`.
7. **Multi-tenancy — three redundant layers:** (1) `req.tenantId` set once in `resolveTenant`, only from the verified JWT, never from client body/query; (2) `BaseTenantService` makes `tenantId` a required first arg on every service method — cross-tenant records are simply invisible (404, not 403, so existence isn't leaked); (3) a Mongoose `tenantScope` plugin that **throws** if any query on a tenant-scoped model lacks `businessId` in its filter — catches bugs in layers 1–2.
8. **Order state machine:** single source of truth (enum + transition graph + per-edge role map) in `server/constants/orderStatus.js`; only `orderStateMachine.service.js` may change `Order.status`; status change + `OrderStatusHistory` insert happen in one Mongo transaction.
9. **Errors:** `AppError` base + subclasses (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`), all routes wrapped in `asyncHandler`, unknown errors logged server-side but only generic message sent to client outside dev.
10. **Hosting recommendation:** Vercel + MongoDB Atlas (Atlas replica sets support the transactional status-history write; Vercel gives free per-PR preview = de facto staging). Flagged for later: live tracking/sockets and file uploads need adjustments on serverless (signed S3/Cloudinary URLs, not local disk).
11. **Phases:** 0 Scaffolding → 1 Foundation (auth/RBAC/business/customer/staff/order CRUD + status workflow) → 2 Proof of Delivery (OTP/photo/signature/GPS) → 3 Payments/COD → 4 Notifications → 5 Live Tracking → 6 Analytics → 7 AI features. **Only Phase 0 and (not yet started) Phase 1 are in scope right now** — no payments, GPS, AI, notifications, invoices, or live tracking until later.

## Stack version gotchas (discovered while scaffolding — don't assume training-era APIs)

`create-next-app@latest` pulled **Next.js 16.3.0, Mongoose 9.9.2, Zod 4.4.3, React 19, Tailwind v4** — all newer than typical model training data. Confirmed by reading the docs bundled in `node_modules/next/dist/docs/`:

- **`middleware.js` is deprecated in Next 16 → renamed `proxy.js`** (export `proxy` instead of `middleware`, same behavior). This matters for the Phase 1 auth page-guard — implement it as `proxy.js`, not `middleware.js`.
- Proxy now **defaults to the Node.js runtime** (not edge-only), so the original "must use `jose` because edge can't run `jsonwebtoken`" constraint is gone — `jose` is still fine to keep as the one JWT lib used everywhere.
- Route Handler dynamic params are **async**: `const { id } = await ctx.params`.
- Tailwind v4 is CSS-first: `@import "tailwindcss";` in `globals.css` + `@tailwindcss/postcss` in `postcss.config.mjs`, no `tailwind.config.js`.
- Zod v4: prefer top-level `z.url()` / `z.email()` over the old `.string().url()` chain.
- Before writing further Next.js/Mongoose/Zod code, check the installed package's own docs/README rather than assuming — this project intentionally tracks current majors.

## What's built so far — Phase 0 (Scaffolding), complete

Git: single commit `57f36c3` — "Phase 0: scaffold DeliverFlow foundation" on branch `master`. `.env.local` exists locally (gitignored, has real generated secrets for local dev) — not committed.

```
.env.example                          # documented template, committed, no real secrets
.gitignore / .prettierignore / .prettierrc.json
AGENTS.md / CLAUDE.md                 # auto-generated by Next.js 16 `next dev`/`build`; left in place, useful warning about training-data drift
eslint.config.mjs                     # eslint-config-next + eslint-config-prettier
jsconfig.json                         # "@/*" -> "./src/*"
next.config.mjs
package.json / package-lock.json
postcss.config.mjs                    # Tailwind v4 (@tailwindcss/postcss)
src/app/
  api/v1/health/route.js              # GET — connects DB, returns the standard envelope
  layout.js, page.js, globals.css     # minimal DeliverFlow-branded placeholder, default create-next-app boilerplate removed
  favicon.ico
src/server/
  config/env.js                       # zod-validated process.env, crashes on boot if invalid
  config/db.js                        # cached Mongoose connection (global-scoped, serverless-safe)
  constants/httpStatus.js
  errors/AppError.js                  # AppError + ValidationError/UnauthorizedError/ForbiddenError/NotFoundError/ConflictError
  errors/handleApiError.js            # shapes the error envelope, hides internals outside dev
  utils/apiResponse.js                # successResponse()/errorResponse() envelope helpers
  utils/asyncHandler.js               # wraps route handlers, forwards thrown errors to handleApiError
```

Dependencies installed: `next react react-dom mongoose zod jose bcryptjs axios framer-motion` (runtime), `tailwindcss @tailwindcss/postcss eslint eslint-config-next prettier eslint-config-prettier` (dev).

Nothing exists yet under `src/components/`, `src/modules/`, `src/context/`, `src/lib/`, or `src/server/{controllers,services,models,middleware,validation}/` — those get created when Phase 1 gives them real content, not as empty placeholders.

## Verification performed

- `npm run lint` — clean, no errors.
- `npx prettier --write .` — clean, formatted.
- `npm run dev` — booted successfully (Next.js 16.3.0, Turbopack, ready in ~11s).
- `curl http://localhost:3000/api/v1/health` while dev server was running — got back `{"success":true,"data":{"status":"ok","db":"connected","timestamp":"..."}}` at HTTP 200. Confirms env validation, DB connection, and the response envelope all work end-to-end against a real local MongoDB.
- Dev server was stopped after the smoke test (not left running).

## What's built so far — Phase 1 slice 1 (Auth + RBAC + tenant isolation), complete

Built on top of Phase 0. Not yet committed to git as of this writing — check `git log`/`git status` for current state.

```
src/lib/businessTypes.js                          # BUSINESS_TYPES, shared by Business.model.js + client forms
src/server/constants/cookies.js                   # ACCESS_TOKEN_COOKIE / REFRESH_TOKEN_COOKIE names
src/server/utils/password.js                       # bcryptjs hash/compare, cost from env.BCRYPT_SALT_ROUNDS
src/server/utils/jwt.js                             # jose sign/verify for access + refresh tokens (no Mongoose import — proxy-safe)
src/server/utils/authCookies.js                     # set/clear httpOnly cookies via next/headers `cookies()`
src/server/utils/tenant.js                          # getTenantId(user) — the only place tenantId is derived
src/server/utils/validateBody.js                    # parse+zod-validate a Route Handler's JSON body
src/server/middleware/authenticate.js               # verifies JWT, loads live User from DB
src/server/middleware/authorizeRoles.js             # throws ForbiddenError if user.role not in allowed list
src/server/middleware/withAuth.js, withRole.js       # Route Handler wrappers composing the above
src/server/validation/auth.validation.js            # zod schemas: register-business, register-customer, login
src/server/services/auth.service.js                 # registerBusinessOwner, registerCustomer, login (with
                                                      #   per-business email disambiguation), refreshSession,
                                                      #   logout, getCurrentSession
src/server/services/business.service.js             # getBusinessForUser — tenant-checked business lookup
src/app/api/v1/auth/{register-business,register-customer,login,refresh,logout,me}/route.js
src/app/api/v1/businesses/{me,[id]}/route.js         # [id] exists specifically to prove cross-tenant 404s
src/proxy.js                                         # optimistic edge redirect (login<->app) via JWT signature check
src/context/AuthContext.jsx                          # bootstraps session via /auth/me, login/logout/register actions
src/components/auth/RequireAuth.jsx                  # client gate for the (app) route group, optional `roles` prop
src/app/(auth)/{layout,login/page,register/page}.js  # centered auth pages, login has disambiguation UI
src/app/(app)/layout.js, page.js                     # wrapped in RequireAuth; dashboard shows user/role/business
src/components/layout/Topbar.jsx                     # user name, business name, Log out button
src/lib/axios.js                                     # response interceptor: silent-refresh-then-retry on 401
```

**Design decisions worth knowing before extending this:**

- JWT in httpOnly/SameSite=Strict cookies (`df_access_token` 15m, `df_refresh_token` 30d, rotated on every
  refresh). **CSRF double-submit cookie was deliberately deferred** — SameSite=Strict covers the main
  cross-site-request vector, but the `CSRF_SECRET` env var is provisioned and unused if this needs hardening later.
- Registration writes (Business+User, User+Customer) use `withOptionalTransaction` (`server/config/db.js`) —
  real Mongo transaction when the deployment supports one (checked once via `hello`, cached), falls back to
  sequential writes with manual compensation (delete the first doc) when it doesn't. **Local dev's `mongod` is
  standalone**, not a replica set, so it always takes the fallback path — tested and confirmed working.
- Login de-duplicates by trying the password against every User doc matching the email _before_ revealing
  multiple businesses exist (avoids leaking account existence via a naive "which business?" prompt). Only
  disambiguates among password-confirmed accounts.
- Tenant isolation: `getTenantId(user)` is the only function allowed to produce a tenantId, and it only ever
  reads `user.businessId` from the authenticated/DB-loaded user — never from request body/query/params.
  Cross-tenant lookups return 404 (existence not leaked), verified against a real second business in testing.
- Customer self-registration requires a `businessSlug` in the request (a customer is always registering _for_
  a specific business) — there's no public page for it yet, only the API; only Business Owner registration got
  a frontend page, per the task scope.

**Gotcha hit during implementation:** after adding ~15 new route files to an already-booted Turbopack dev
server, all of them 404'd (not 405) even though the files were correct — stale `.next` Turbopack cache from a
prior Phase 0 session. Fix was `rm -rf .next` + restart. If new routes 404 unexpectedly, try that before
suspecting the route code.

**Verified (2026-08-13):** all of registration (business owner + customer), login (incl. per-business
disambiguation), logout (incl. that a captured pre-logout refresh token is truly rejected, not just cookie-
cleared), protected-route enforcement, invalid/tampered-token rejection, role-based 403, and cross-business
404 were tested directly against the API with curl. The full browser flow (redirect-when-logged-out → register
→ dashboard → logout → re-login → invalid-credentials) was also driven end-to-end with Playwright against a
live dev server — see chat history for the two real bugs this caught (an unassociated `<label>`/`<select>` pair
breaking accessibility, and `clearAuthCookies` not actually clearing cookies that were set with an explicit
`domain`).

## What's built so far — Customer Management, complete

Built on top of the auth/RBAC slice. Business Owner and Business Manager only (not Super Admin — customers
are tenant data, not a platform-admin concern).

```
src/server/constants/customerStatus.js               # CUSTOMER_STATUS ACTIVE/INACTIVE
src/server/validation/customer.validation.js          # zod: address, create, update, set-status, list/order query schemas
src/server/utils/validateQuery.js                     # zod-validate a Route Handler's URL search params
src/server/services/customer.service.js               # create/list/get/update/setStatus/getOrderHistory —
                                                        #   all tenant-scoped via getTenantId, cross-tenant 404s
src/app/api/v1/customers/route.js                      # GET (list, search, status filter, pagination), POST
src/app/api/v1/customers/[id]/route.js                 # GET, PATCH
src/app/api/v1/customers/[id]/status/route.js          # PATCH — deactivate/reactivate
src/app/api/v1/customers/[id]/orders/route.js          # GET — paginated order history
src/lib/customerStatus.js                              # client-safe status label/badge-variant lookup
src/components/customers/                              # CustomersPage, CustomerTable, CustomerFormModal
                                                        #   (create+edit, address list editor), CustomerDetail,
                                                        #   CustomerOrderHistory, CustomerStatusBadge, skeleton
src/app/(app)/customers/page.js, [id]/page.js
```

Shared UI additions made along the way (generic, not customer-specific): `Modal` gained a `size` prop
(`sm`/`md`/`lg`, default unchanged); added `ui/Textarea.jsx` (mirrors `Input`) and `ui/ConfirmDialog.jsx`
(generic confirm/cancel modal) and `ui/Pagination.jsx` (page/limit/total → Previous/Next controls) — all
reusable by later features (Orders, Delivery Staff).

**Design decisions worth knowing before extending this:**

- Customer's existing `isActive` boolean (from Phase 0 scaffolding) is exposed over the API as
  `status: "ACTIVE" | "INACTIVE"` (sanitizeCustomer in customer.service.js) rather than renaming the schema
  field — keeps the DB shape stable while giving the API the enum-style contract the UI expects.
- Addresses are **replace-whole-array** on both create and edit — no per-address sub-resource endpoints. The
  edit form always submits the complete address list; `toAddressDocs` in customer.service.js normalizes
  `isDefault` server-side (first flagged address wins; if none flagged and the list is non-empty, the first
  address becomes default) so the client never has to enforce that invariant itself.
- `addressSchema` stores GeoJSON `geo` (`{type:"Point", coordinates:[lng,lat]}`); the API/UI layer works with
  flat `latitude`/`longitude` and the service converts both directions.
- Order history reuses the existing `Order` model directly (no Order Management feature built yet) — just
  `Order.find({businessId, customerId})`, no Payment join. Revisit once Order Management lands, since that
  service will own richer order-list logic this may want to delegate to instead of duplicating.
- `CustomerFormModal` is split into an always-mounted outer `Modal` wrapper and an inner `CustomerForm` that
  only exists while `isOpen` is true — this was **required**, not stylistic: this project's ESLint config
  enforces `react-hooks/set-state-in-effect` and `react-hooks/refs` (React Compiler-oriented rules), which
  reject the common "reset form state in a `useEffect` keyed on `isOpen`" pattern and reject reading/writing a
  `ref` inside a `useState` lazy initializer. Mounting `CustomerForm` fresh on every open (via Modal's own
  `AnimatePresence`-gated conditional render) gets correct-by-construction reset with no effect needed. Any
  future modal-based form (Delivery Staff, etc.) should follow the same split rather than reintroducing a
  reset effect.
- Data-fetching components (`CustomersPage`, `CustomerDetail`, `CustomerOrderHistory`) deliberately do **not**
  reset to a `"loading"` status inside the fetch `useEffect` on every dependency change (same lint rule) —
  only the very first mount shows the skeleton; subsequent search/page/filter changes show stale data until
  the new result swaps in (stale-while-revalidate), which is also arguably better UX (no flicker). `retry()`
  callbacks (button `onClick`, not inside an effect) still explicitly reset to loading before refetching.
- Search is server-side (`$or` regex over name/phone/email, user input escaped before building the `RegExp`),
  debounced 300ms client-side, not URL-synced — matches the login page's pattern of local component state
  rather than adding query-string plumbing that nothing else in the app uses yet.

**Verified (2026-08-13):** full CRUD, search, pagination, duplicate-phone conflict (409), validation errors
(400), default-address normalization, and empty order history were driven directly against the API with curl
using two freshly-registered test businesses. Cross-tenant isolation confirmed: Business B gets 404 (not 403)
fetching, listing, or deactivating Business A's customer — existence isn't leaked. Unauthenticated requests
get 401. Both `/customers` and `/customers/[id]` pages were confirmed to server-render (HTTP 200, no Next.js
error overlay markers) with a real session cookie. **Not verified: interactive browser testing** (clicking
through the add/edit modal, the address editor, the deactivate confirm dialog) — no browser automation tool
was available in that session. `npm run lint` and `prettier --write` are clean over the full changed set.

## What's built so far — Delivery Staff Management, complete

Business Owner and Business Manager only (same tenant-scoped pattern as Customer Management). Covers staff
CRUD, activate/deactivate/suspend, availability, delivery history, performance metrics, and a delivery
executive login flow reusing the existing auth system — no delivery-execution logic (assignment, live
tracking, order state changes) was built, per explicit scope.

```
src/server/constants/deliveryStaffStatus.js           # DELIVERY_STAFF_STATUS ACTIVE/INACTIVE/SUSPENDED
src/server/constants/availability.js                   # AVAILABILITY ONLINE/OFFLINE/BUSY
src/server/models/DeliveryStaff.model.js               # reworked from Phase 0 scaffold: status/availability
                                                        #   enums replaced, profilePhotoUrl added, phone
                                                        #   dropped (User.phone is now the single source)
src/server/validation/deliveryStaff.validation.js       # zod: create/update/status/availability/list/history
src/server/validation/auth.validation.js                # passwordSchema now exported for reuse here
src/server/services/deliveryStaff.service.js            # create/list/get/update/setStatus/setAvailability/
                                                        #   getHistory/getPerformanceMetrics — all tenant-
                                                        #   scoped via getTenantId, cross-tenant 404s
src/app/api/v1/delivery-staff/route.js                  # GET (list, search, status/availability filter,
                                                        #   pagination), POST
src/app/api/v1/delivery-staff/[id]/route.js              # GET, PATCH
src/app/api/v1/delivery-staff/[id]/status/route.js        # PATCH — activate/deactivate/suspend
src/app/api/v1/delivery-staff/[id]/availability/route.js  # PATCH — online/offline/busy
src/app/api/v1/delivery-staff/[id]/history/route.js       # GET — paginated delivery history (reuses Order)
src/app/api/v1/delivery-staff/[id]/metrics/route.js       # GET — performance metrics (reuses Order)
src/lib/deliveryStaffStatus.js, src/lib/availability.js   # client-safe label/badge-variant lookups
src/components/deliveryStaff/                            # DeliveryStaffPage, DeliveryStaffList (responsive
                                                        #   table + card grid), DeliveryStaffFormModal
                                                        #   (create+edit), DeliveryStaffDetail, badges,
                                                        #   PerformanceMetrics, DeliveryHistoryTable, skeleton
src/app/(app)/delivery-staff/page.js, [id]/page.js
src/components/layout/Sidebar.jsx                        # Delivery Staff link enabled; nav items gained a
                                                        #   `roles` filter (Customers + Delivery Staff are now
                                                        #   BUSINESS_OWNER/MANAGER-only in the sidebar too)
```

**Design decisions worth knowing before extending this:**

- **User vs DeliveryStaff field split**: name/email/phone/password live on `User` (role `DELIVERY_EXECUTIVE`);
  `DeliveryStaff` holds only operational fields (employeeCode, profilePhotoUrl, status, availability,
  joinedAt). The Phase 0 scaffold had a duplicate `phone` on `DeliveryStaff` — removed, since `userId` is
  always required (1:1), there's no case where it's needed separately from `User.phone`.
- **Status gates login directly**: `setDeliveryExecutiveStatus` keeps `DeliveryStaff.status` in sync with
  `User.isActive` (`ACTIVE` → `isActive: true`, else `false`). No auth-code changes were needed — the existing
  `authenticateRequest` already re-loads the user from DB and checks `isActive` on _every_ request (not just
  login), so suspending/deactivating an executive invalidates their session immediately, confirmed live: an
  already-issued access token started 401ing on the very next request after suspension. Non-ACTIVE also bumps
  `refreshTokenVersion` so a captured refresh token can't be used to get a new access token either.
- **No invite/email infra exists**, so creating a delivery executive has the Business Owner/Manager set a
  temporary password directly in the create form (mirrors `registerBusinessOwner`) — the executive logs in
  immediately via the existing `/login` page with no code changes there; login was already role-agnostic.
  There's no forced-password-change-on-first-login flow; flagged as a possible future hardening, not required
  by this task.
- **employeeCode is unique per business, not globally** (`{businessId, employeeCode}` compound index) — two
  businesses can both have an `EMP-001`, confirmed working in testing.
- **Delivery history and performance metrics reuse the existing `Order` model directly** (`Order.deliveryStaffId`,
  already denormalized on the schema), same approach as Customer's order history — no new delivery-execution
  logic, just read-only queries/counts. Both return empty/zero until Order Management + assignment exist;
  confirmed the endpoints behave correctly (empty list, zero metrics) against orderless test staff.
- **List search** spans both collections: resolves matching `User` ids (name/phone/email) first, then filters
  `DeliveryStaff` by `{employeeCode match} OR {userId in matched ids}` — two simple queries instead of an
  aggregate `$lookup`, consistent with this codebase's preference for plain Mongoose queries over aggregation
  pipelines outside of `dashboard.service.js`.
- **Profile photo is a plain URL field**, not a file upload — no S3/Cloudinary is wired up yet (flagged in the
  architecture doc as a later serverless-specific concern), so the form just accepts a URL and the list/detail
  views render it via a plain `<img>` (arbitrary external hosts, so `next/image` would need per-host remote
  patterns that don't make sense for user-supplied URLs).
- **Sidebar nav items gained a `roles` filter.** Previously irrelevant (only Business Owner/Manager could ever
  log in), but now that Delivery Executives are real accounts, an un-gated Customers/Delivery Staff link would
  404^H^H403 for them. Dashboard link stays ungated since `(app)/page.js` already branches its content by role.

**Verified (2026-08-14):** registered two fresh test businesses via curl; full delivery-staff CRUD, search,
status/availability filters, and duplicate-key conflicts (employeeCode and email, both per-business) tested
directly against the API. Cross-tenant isolation confirmed: Business B gets 404 (not 403) fetching or
modifying Business A's staff, and both businesses can independently use employee code `EMP-001`. Delivery
executive login verified end-to-end: create → login → `/auth/me` → 403 on management endpoints (correct, not
their role) → suspend → immediate 401 on the still-valid access token → refresh also rejected → fresh login
rejected → reactivate → fresh login succeeds again. Validation errors (weak password, bad status enum) return
400 with details. `/delivery-staff` and `/delivery-staff/[id]` pages confirmed to server-render (HTTP 200,
correct title, no error-overlay markers, expected `RequireAuth` "Checking your session…" SSR fallback — same
pattern already established for `/customers`). `npm run lint` is clean; Prettier applied to all new/changed
files (not the whole repo — some pre-existing files, e.g. dashboard components and this file, were already
unformatted before this session and were left as found). **Not verified: interactive browser testing** (no
browser automation tool was available this session, same limitation noted for Customer Management) — the
add/edit modal, status action buttons, availability dropdown, and responsive card/table breakpoint switch
have not been visually clicked through.

## What's built so far — Order Management, complete

Business Owner and Business Manager only. Covers order create/list/detail, the enforced order-status state
machine, payment-status updates, and the reusable status timeline. Delivery assignment (picking a specific
`DeliveryStaff`) was explicitly out of scope — `deliveryStaff`/`assignedStaffId` stay `null` until that
feature lands; this slice only implements the `ASSIGNED` _status value_ being reachable manually.

```
src/server/constants/paymentMethod.js, paymentStatus.js   # PAYMENT_METHOD (COD/ONLINE), PAYMENT_STATUS
                                                            #   (PENDING/PAID/FAILED/REFUNDED — no PROCESSING)
src/server/constants/orderStatus.js                        # RETRY dropped (Phase 0 scaffold had it; this
                                                            #   task's spec lists exactly 8 statuses) —
                                                            #   DELIVERY_ATTEMPTED now loops back to
                                                            #   OUT_FOR_DELIVERY directly. ORDER_STATUS_TRANSITIONS
                                                            #   is the single source of truth for legal moves.
src/server/models/Counter.model.js                         # {businessId, key, value} — atomic per-business
                                                            #   sequence generator (order numbers today)
src/server/models/Order.model.js                            # +subtotal/deliveryFee/discount (totalAmount
                                                            #   already existed as the grand total)
src/server/models/Payment.model.js                          # now imports PAYMENT_METHOD_VALUES/
                                                            #   PAYMENT_STATUS_VALUES instead of inline arrays
src/server/validation/order.validation.js                   # zod: create (with a superRefine capping discount
                                                            #   at subtotal+deliveryFee), list query, change-
                                                            #   status, update-payment-status
src/server/services/orderStateMachine.service.js            # changeOrderStatus — the ONLY function allowed to
                                                            #   write Order.status (PROGRESS.md architecture #8):
                                                            #   validates the transition, updates Order +
                                                            #   denormalized Delivery.status/timestamps, and
                                                            #   inserts the OrderStatusHistory entry, all in one
                                                            #   withOptionalTransaction call. Supports optional
                                                            #   `expectedStatus` for optimistic concurrency.
src/server/services/order.service.js                        # createOrder (pre-generates Order/Delivery/Payment
                                                            #   ids so all three can cross-reference without a
                                                            #   two-phase create), listOrders (search/status/
                                                            #   paymentStatus/date-range/pagination), getOrder
                                                            #   (full detail incl. resolved status-history actor
                                                            #   names), updateOrderPaymentStatus
src/app/api/v1/orders/route.js                              # GET (list), POST (create)
src/app/api/v1/orders/[id]/route.js                          # GET (detail)
src/app/api/v1/orders/[id]/status/route.js                   # POST — state-machine-guarded status change
src/app/api/v1/orders/[id]/payment/route.js                  # PATCH — payment status (no transition graph;
                                                            #   COD/refunds don't follow the delivery lifecycle)
src/lib/orderStatus.js                                       # +ORDER_STATUS_TRANSITIONS mirror (UX-only, the
                                                            #   backend re-validates independently), RETRY/
                                                            #   PROCESSING entries removed
src/lib/paymentMethod.js                                     # PAYMENT_METHOD_LABELS
src/components/orders/OrderStatusTimeline.jsx                 # the reusable, presentational status-history
                                                            #   timeline this task explicitly asked for — takes
                                                            #   only an `events` prop, droppable anywhere
src/components/orders/                                       # OrdersPage, OrderTable, OrderListSkeleton,
                                                            #   OrderFormModal (+CustomerPicker search-select),
                                                            #   OrderDetail
src/app/(app)/orders/page.js, [id]/page.js
src/components/layout/Sidebar.jsx                            # Orders nav link enabled (was a disabled "Soon"
                                                            #   placeholder)
```

Also touched: `src/server/services/dashboard.service.js` and `deliveryStaff.service.js` had their
`ACTIVE_*_STATUSES` arrays' `ORDER_STATUS.RETRY` entries removed (RETRY no longer exists); `CustomerOrderHistory.jsx`
and `DeliveryHistoryTable.jsx` now link each row's order number to `/orders/:id`, now that the page exists.

**Design decisions worth knowing before extending this:**

- **RETRY status removed.** Phase 0's scaffold (and the original architecture doc) had a separate `RETRY`
  status between `DELIVERY_ATTEMPTED` and `OUT_FOR_DELIVERY`. This task's spec listed exactly 8 statuses with
  no RETRY, and no `Order` documents existed yet, so `DELIVERY_ATTEMPTED` now transitions straight back to
  `OUT_FOR_DELIVERY` (a failed attempt just means the executive goes out again) — one fewer status with the
  same reachable state graph. If Phase 2+ ever needs to distinguish "queued for retry" from "actively en
  route," that's an additive change, not a revert.
- **Order/Delivery/Payment are created together** via three pre-generated ObjectIds (`orderId`, `deliveryId`,
  `paymentId` all minted client-side before any insert), so each document can reference the others without a
  two-phase create-then-patch. Inside `withOptionalTransaction`; on the no-transaction fallback path (standalone
  local `mongod`), a thrown error triggers manual cleanup of whichever of the three docs got created — same
  compensating-delete pattern as `deliveryStaff.service.js`'s `createDeliveryExecutive`.
- **Order numbers are per-business sequential** (`ORD-00001`, `ORD-00002`, …) via the new `Counter` model —
  an atomic `findOneAndUpdate({businessId, key}, {$inc:{value:1}}, {upsert:true})`, not a max-scan or a
  create-and-retry-on-conflict loop. Verified two businesses both independently start at `ORD-00001`.
- **Payment status has no transition graph**, unlike order status — any value is directly reachable via
  `PATCH /orders/:id/payment`. Real-world payment state doesn't follow the delivery lifecycle (COD is
  collected independently of delivery completion, refunds happen after cancellation), so constraining it the
  same way `ORDER_STATUS_TRANSITIONS` constrains order status would be modeling a rule that doesn't exist.
- **Optimistic concurrency via `expectedStatus`**: the frontend always sends the status it last displayed as
  `expectedStatus` when changing order status; the backend 409s with `STALE_STATUS` if the order moved on
  since, rather than silently overwriting a transition another tab/user already made. Verified directly against
  the API (stale expectedStatus rejected, correct one accepted).
- **List search does two plain queries, no aggregation** — resolves matching `Customer` ids by name/phone
  first, then filters `Order` by `{$or: [{orderNumber}, {customerId: $in}]}` — mirrors
  `deliveryStaff.service.js`'s `resolveSearchMatch` pattern. `getOrder` similarly avoids `.populate()` on the
  tenant-scoped `Customer`/`DeliveryStaff` models (their `tenantScope` plugin would refuse an unscoped
  populate query) in favor of plain follow-up queries — consistent with this codebase's established
  preference for plain Mongoose queries over aggregation outside `dashboard.service.js`.
- **`deliveryAddress` is a point-in-time snapshot**, not a live reference to a `Customer.addresses` entry
  (same as the Phase 0 `Order.model.js` comment already said) — the create-order form pre-fills from a
  selected customer's saved addresses but the submitted address is always a plain object the customer's later
  address-book edits can never retroactively change.
- **`OrderFormModal`'s `CustomerPicker`** is a debounced search-select hitting `GET /customers?search=`. Its
  debounce effect defers every `setState` call (including `setIsLoading(true)`) into the `setTimeout`
  callback, never synchronously in the effect body — required by this codebase's `react-hooks/set-state-in-
effect` lint rule (see the Customer Management section above), same pattern `CustomersPage.jsx`'s existing
  search debounce already uses.
- **The status-change confirmation dialog uses `Modal` directly, not the shared `ConfirmDialog`** — it needs
  an optional note textarea alongside the confirmation text, and `ConfirmDialog` wraps `description` in a
  single `<p>`, which can't validly contain a `<Textarea>`. `ConfirmDialog` itself is untouched and still used
  as-is for the plain confirm/cancel cases (Customer deactivate/reactivate, Delivery Staff status changes).

**Verified (2026-08-14):** full order lifecycle driven directly against the API with curl using the same two
test businesses pattern as prior phases — create (amount math: subtotal/deliveryFee/discount/total all
correct), list with search (by order number and by customer name) + status filter + paymentStatus filter +
pagination, get detail (customer/address/items/payment/delivery/timeline all present, `deliveryStaff` and
`proofOfDelivery` correctly `null`). State machine: invalid transition rejected (409
`INVALID_STATUS_TRANSITION`), invalid enum value rejected (400), stale `expectedStatus` rejected (409
`STALE_STATUS`), valid transition accepted and `Delivery` timestamps/`attemptsCount` updated correctly, full
happy-path `PENDING → … → DELIVERED` walked end-to-end, `DELIVERY_ATTEMPTED → OUT_FOR_DELIVERY` retry loop-back
confirmed (status correct, `attemptsCount` not double-incremented), terminal states (`DELIVERED`, `CANCELLED`)
correctly reject any further transition, cancellation correctly stores the note as `cancelReason`. Payment
status update verified (`PAID` sets `paidAt`). Order-number sequencing verified independent per business (both
start at `ORD-00001`). Cross-tenant isolation verified: Business B gets 404 (not 403) on Business A's order via
GET, status-change, and using Business A's customerId on create; unauthenticated requests get 401.
Create-order validation verified: discount-exceeds-subtotal+fee rejected, empty items array rejected, invalid
payment method rejected. `/orders` and `/orders/[id]` pages confirmed to server-render (HTTP 200, correct
title, no error-overlay markers) with a real session cookie — same SSR-only verification level as Customer/
Delivery Staff Management. `npm run lint` is clean over the full changed set. **Not verified: interactive
browser testing** (no browser automation tool available this session, same limitation as every prior phase) —
the create-order modal (customer search-select, address chip-fill, item repeater), the status-change modal,
the payment-status select, and responsive breakpoints have not been visually clicked through.

## What's built so far — Delivery Assignment, complete

Business Owner and Business Manager only. Picking a `DeliveryStaff` for a `PENDING` order (making `ASSIGNED`
something more than a manual status flip, per this section's own prior "next step" note), reassignment while
still `ASSIGNED`, and the Delivery Executive's own worklist dashboard.

```
src/server/models/Delivery.model.js                  # +assignedBy (User ref) — who performed the
                                                        #   (re)assignment; assignedAt already existed
src/server/services/orderStateMachine.service.js       # +loadAssignableStaff (exported: tenant + ACTIVE
                                                        #   check, reused by deliveryAssignment.service.js);
                                                        #   changeOrderStatus now requires + validates
                                                        #   deliveryStaffId whenever toStatus is ASSIGNED and
                                                        #   attaches it to Order/Delivery atomically with the
                                                        #   status write — still the only function that
                                                        #   changes Order.status (architecture #8)
src/server/services/deliveryAssignment.service.js      # assignDeliveryStaff (dispatcher: PENDING order ->
                                                        #   delegates to changeOrderStatus; ASSIGNED order ->
                                                        #   direct staff swap in its own transaction, re-
                                                        #   checked against a race; anything else -> 409
                                                        #   ORDER_NOT_ASSIGNABLE), listAvailableDeliveryExecutives
                                                        #   (ACTIVE staff + availability + active-delivery
                                                        #   count via one aggregate, sorted least-busy-first)
src/server/services/dashboard.service.js               # +getDeliveryExecutiveDashboard — own DeliveryStaff
                                                        #   profile's active worklist only, never the whole
                                                        #   tenant's orders
src/server/validation/order.validation.js              # +assignDeliveryStaffSchema
src/app/api/v1/orders/[id]/assign/route.js              # POST — sub-resource action (architecture #5),
                                                        #   BUSINESS_OWNER/MANAGER only
src/app/api/v1/delivery-staff/available/route.js        # GET — unpaginated ACTIVE-staff picker list,
                                                        #   deliberately separate from the paginated/filtered
                                                        #   GET /delivery-staff used by Delivery Staff Mgmt
src/app/api/v1/dashboard/delivery-executive/route.js     # GET — DELIVERY_EXECUTIVE only
src/lib/format.js                                       # +formatAddressOneLine
src/components/assignments/                             # AssignmentModal (shared assign/reassign picker,
                                                        #   fresh-mount-per-open like CustomerFormModal),
                                                        #   UnassignedOrdersTable, AvailableExecutivesPanel,
                                                        #   AssignmentsPage (the Manager view)
src/app/(app)/assignments/page.js
src/components/layout/Sidebar.jsx                        # +Assignments nav link (management roles only)
src/components/orders/OrderDetail.jsx                     # Assign/Reassign button (ASSIGNED excluded from
                                                        #   the generic "Mark <status>" buttons — it now needs
                                                        #   the picker, not just a note) wired to AssignmentModal
src/components/dashboard/DeliveryExecutiveDashboard.jsx   # the Delivery Executive view (Today's assigned
                                                        #   deliveries, active count, customer/address/amount/
                                                        #   status per card), 20s poll so a fresh assignment
                                                        #   shows up without a manual reload
src/app/(app)/page.js                                     # DELIVERY_EXECUTIVE role now renders
                                                        #   DeliveryExecutiveDashboard instead of the plain
                                                        #   landing view (CUSTOMER still gets the plain view)
```

**Design decisions worth knowing before extending this:**

- **Assignment is split across two services on purpose.** The PENDING -> ASSIGNED case goes through
  `changeOrderStatus` (orderStateMachine.service.js) because that's still the only function allowed to write
  `Order.status` — `deliveryAssignment.service.js` just supplies `deliveryStaffId` as an extra option and lets
  the state machine validate + attach it atomically with the transition. The ASSIGNED -> ASSIGNED reassignment
  case _doesn't_ go through the state machine at all (no status change, and ASSIGNED isn't in its own allowed-
  transitions list) — it's a direct, separately-transacted field swap in `deliveryAssignment.service.js`, re-
  checking the order is still ASSIGNED inside its own transaction to avoid a race with a concurrent status
  change made between the initial branch-decision read and the write.
- **Eligibility (`loadAssignableStaff`) is one shared function**, exported from orderStateMachine.service.js and
  reused by deliveryAssignment.service.js's reassignment path — tenant-scoped lookup + `ACTIVE` status check,
  same 404-not-403 (existence not leaked) pattern as every other cross-tenant lookup in this codebase.
- **"Record who assigned / when" is `Delivery.assignedBy` + `assignedAt`**, overwritten on every (re)assignment
  — reflects the _current_ assignment, not a full assignment history. `assignedAt` already existed (Order
  Management's `DELIVERY_TIMESTAMP_FIELDS`); only `assignedBy` was new. No separate audit-log collection was
  added — out of scope for what was asked, and `OrderStatusHistory` still separately records the PENDING ->
  ASSIGNED status transition itself (actor + timestamp) for the first-assignment case.
- **`GET /delivery-staff/available` is intentionally unpaginated and separate** from the existing paginated/
  filterable `GET /delivery-staff` (Delivery Staff Management's list) — an assignment picker wants "all eligible
  people right now," not a paged table, and mixing the two concerns would've meant threading an
  `activeDeliveryCount` aggregate into a query that has nothing to do with assignment for every other caller of
  that endpoint.
- **The Manager view is a dedicated `/assignments` page**, not just an OrderDetail action — matches the task's
  explicit "Unassigned orders / Available delivery executives / Active delivery count / Assignment action"
  layout as one workflow screen. OrderDetail still got its own Assign/Reassign button (reusing the same
  `AssignmentModal`) since viewing a single order and needing to (re)assign it from there is also a natural
  entry point, especially for reassignment.
- **The Delivery Executive dashboard polls every 20s** (`setInterval`, plain refetch) rather than using
  websockets/SSE — there's no live-tracking infra yet (that's Phase 5), and polling is the smallest thing that
  satisfies "must immediately see the assigned order" without the executive manually reloading. Its worklist
  query reuses the same `ACTIVE_DELIVERY_STATUSES` set already defined in dashboard.service.js for the business
  dashboard's active-deliveries list — "today's deliveries" is implemented as "currently active assignments,"
  not a literal calendar-day filter, since a delivery assigned yesterday and still in flight is still work the
  executive needs to see.
- **Delivery Executives cannot reach any tenant-wide order endpoint** — `/orders`, `/orders/:id`, etc. all stay
  `BUSINESS_OWNER`/`BUSINESS_MANAGER`-only, so their dashboard is a wholly separate, narrower-scoped endpoint
  (`/dashboard/delivery-executive`) that only ever queries by their own `DeliveryStaff._id`, never a client-
  supplied id.

**Verified (2026-08-14):** ran a 30-assertion scripted smoke test (Node `fetch`, per-session cookie jars) against
a live dev server covering: available-executives list (active-only, starts at 0 active each), first assignment
(PENDING -> ASSIGNED, `deliveryStaff` populated, `delivery.assignedAt` set), active-count updates + least-busy-
first sorting after assignment, reassignment (status stays ASSIGNED, executive swaps), inactive-staff assignment
rejected (409 `STAFF_NOT_ACTIVE`), cancelled-order assignment rejected (409 `ORDER_NOT_ASSIGNABLE` — the same
branch also covers every other non-PENDING/ASSIGNED status), the generic `/orders/:id/status` endpoint now
rejecting a bare `toStatus: "ASSIGNED"` with no `deliveryStaffId` (400), cross-tenant rejection both directions
(Business B can't touch Business A's order — 404; Business A can't assign Business B's staff id — 404),
unauthenticated (401) and wrong-role delivery-executive (403) rejection, and both delivery executives' own
dashboards (the one reassigned away sees 0 active deliveries, the one currently assigned sees the order with
customer/address/amount/status all present). All 30 assertions passed. `npm run lint` is clean; Prettier applied
to all new/changed files. `/assignments`, `/orders/:id` (with a real order), and `/` (as a fresh business owner)
all confirmed to server-render (HTTP 200, correct title, no error-overlay markers) with a real session cookie —
same SSR-only verification level as every prior phase. **Not verified: interactive browser testing** (still no
browser automation tool available this session) — the AssignmentModal's picker list, the Assign/Reassign buttons
on OrderDetail, the Delivery Executive dashboard's card layout, and responsive breakpoints have not been
visually clicked through.

## What's built so far — Delivery Execution (Proof of Delivery, OTP only), complete

Delivery Executive only. Covers the mobile-first execution flow this task asked for: view assigned deliveries,
open delivery details, call/navigate, and walk the order through
`ASSIGNED -> OUT_FOR_DELIVERY -> ARRIVED -> OTP_VERIFIED -> DELIVERED`, plus a delivery history screen. Photo/
signature/GPS capture (the rest of Phase 2's "Proof of Delivery") was **not** built — out of this task's explicit
10-step scope, left for later.

```
src/server/constants/otp.js                          # OTP_LENGTH=6, OTP_TTL_MINUTES=10
src/server/utils/otp.js                               # generateOtpCode() only — see note below on why this
                                                        #   isn't hashed like a password
src/server/validation/deliveryExecution.validation.js  # zod: listMyDeliveriesQuerySchema (scope/page/limit),
                                                        #   verifyDeliveryOtpSchema (6-digit code)
src/server/services/deliveryExecution.service.js       # listMyDeliveries, getMyDeliveryDetail, startDelivery,
                                                        #   markArrived (+issues/resends OTP), verifyDeliveryOtp,
                                                        #   completeDelivery — every one of them loads the
                                                        #   executive's own DeliveryStaff profile first and
                                                        #   refuses (403) any order not assigned to *that*
                                                        #   staff._id, on top of the usual tenant scoping (404
                                                        #   cross-business). All status writes still go through
                                                        #   orderStateMachine.service.js's changeOrderStatus —
                                                        #   this service only adds the ownership gate + OTP
                                                        #   business logic on top, per architecture #8.
src/server/services/order.service.js                   # getOrder(): ProofOfDelivery query now
                                                        #   .select("+otp.code"); proofOfDelivery.otpCode
                                                        #   surfaces the live code only while ARRIVED+unverified
src/app/api/v1/delivery-executive/deliveries/route.js              # GET — list, scope=ACTIVE|HISTORY
src/app/api/v1/delivery-executive/deliveries/[id]/route.js          # GET — detail
src/app/api/v1/delivery-executive/deliveries/[id]/start/route.js    # POST — ASSIGNED -> OUT_FOR_DELIVERY
src/app/api/v1/delivery-executive/deliveries/[id]/arrived/route.js  # POST — OUT_FOR_DELIVERY -> ARRIVED
                                                        #   (issues OTP); also callable again while ARRIVED to
                                                        #   resend a fresh code, no status change
src/app/api/v1/delivery-executive/deliveries/[id]/verify-otp/route.js  # POST {code} — ARRIVED -> OTP_VERIFIED
src/app/api/v1/delivery-executive/deliveries/[id]/complete/route.js    # POST — OTP_VERIFIED -> DELIVERED
src/lib/otp.js                                         # OTP_LENGTH client mirror
src/components/myDeliveries/                           # DeliveryListPage (shared list for both My Deliveries
                                                        #   and History, scope-parametrized), DeliveryExecution
                                                        #   Detail (call/navigate buttons, progress stepper, OTP
                                                        #   entry, sticky bottom action bar), DeliveryProgressSteps
                                                        #   (5-step stepper), OtpInput
src/app/(app)/my-deliveries/page.js, history/page.js, [id]/page.js
src/components/layout/Sidebar.jsx                       # +My Deliveries / +Delivery History nav links
                                                        #   (DELIVERY_EXECUTIVE-only)
src/components/dashboard/DeliveryExecutiveDashboard.jsx  # cards now link to /my-deliveries/:id; added
                                                        #   My deliveries / History header buttons
src/components/orders/OrderDetail.jsx                    # Proof of delivery card shows the live OTP (see below)
                                                        #   to BUSINESS_OWNER/BUSINESS_MANAGER when present
```

**Design decisions worth knowing before extending this:**

- **Superseded — see the "Proof of Delivery (Photo, Signature, GPS, OTP hardening)" section below.** The two
  bullets that used to be here (plaintext-by-design OTP storage + a manager-relay UI reading the live code to
  the customer by phone) described the state of this feature _before_ that later session. OTP is now bcrypt-
  hashed and delivered through a real (if currently stubbed) notification path — the manager-relay callout no
  longer exists. Left this note here instead of silently deleting the history, since the reasoning that led to
  the original plaintext choice is still worth understanding if a future session ever needs to re-evaluate it.
- **The executive never sees the plaintext OTP through their own API**, even though it flows through the same
  `getOrder()` function. `deliveryExecution.service.js`'s `getMyDeliveryDetail()` explicitly strips
  `otpCode` back to `null` before returning — verified live (a smoke-test assertion checks
  `proofOfDelivery.otpCode === null` on the executive's own response right after marking arrived). This is what
  makes OTP verification a real check that the executive is actually with the customer, not just a formality.
- **"Mark arrived" doubles as "resend OTP.**" Calling the `/arrived` endpoint a second time while the order is
  already `ARRIVED` skips the (now-illegal) status transition and just issues a fresh code — the same action a
  field executive would naturally retry if the customer says the code expired. Verified live: resending changes
  the code (confirmed different from the first) and immediately invalidates the old one (the stale code was
  correctly rejected as `OTP_INVALID`/`OTP_EXPIRED` afterward).
- **All four hard "cannot" requirements are enforced by one shared ownership gate**
  (`loadOwnStaffProfile` + `loadOwnOrder` in `deliveryExecution.service.js`), not scattered per-action checks:
  an order's `deliveryStaffId` must equal the caller's own `DeliveryStaff._id` or the request is rejected before
  any status logic runs. An unassigned order has `deliveryStaffId: null`, which can never match a real staff id,
  so "mark an unassigned order as delivered" is refused the exact same way as "modify another executive's
  delivery" — same code path, no special case needed. Cross-business access is still caught one layer earlier
  by the existing tenant-scoped `Order.findOne({_id, businessId})` (404, not 403 — existence not leaked, same
  convention as every other cross-tenant lookup in this codebase). "Change payment amount" needed no explicit
  guard — the executive-facing route surface simply never exposes any payment-mutating endpoint.
- **Every status write still funnels through `orderStateMachine.service.js`'s `changeOrderStatus`**
  (architecture #8) — `deliveryExecution.service.js` never touches `Order.status` directly. Each action function
  (`startDelivery`, `markArrived`, `verifyDeliveryOtp`, `completeDelivery`) first asserts the order's _current_
  status server-side (never trusting a client-sent `expectedStatus`) before calling `changeOrderStatus`, so
  skipping a state is rejected twice over: once by this service's own check (409 `INVALID_STATUS_TRANSITION`,
  with a friendly action-specific message) and again by `changeOrderStatus`'s independent transition-graph
  validation if the first check were ever bypassed.
- **Mobile UI is a single reusable list component** (`DeliveryListPage`, parametrized by `scope`) plus one
  detail component (`DeliveryExecutionDetail`) that renders different primary actions based on `order.status` —
  large full-width buttons, a sticky bottom action bar on mobile (reverts to a normal in-flow card at `md:`), a
  5-step progress stepper, and a big centered numeric OTP input (`inputMode="numeric"`, `autoComplete="one-time-
code"` for the mobile OTP-autofill keyboard). "Call customer" and "Navigate" don't use `<a>` tags (nesting an
  anchor's semantics under `Button`'s always-a-`<button>` markup would be invalid HTML) — they use
  `window.location.href = "tel:..."` and `window.open(mapsUrl, "_blank")` from a normal button `onClick` instead.
  Framer Motion is used only where it adds real feedback: OTP input shakes on a wrong code, the stepper's active
  step scales up, list cards stagger in — no animation for animation's sake.
- **`getMyDeliveryDetail` reuses `order.service.js`'s `getOrder()` wholesale** (same customer/address/items/
  payment/timeline shape the manager's `OrderDetail` already renders) rather than building a second parallel
  shaping function — the only executive-specific step is the ownership check beforehand and the OTP-code strip
  after. `listMyDeliveries` deliberately does **not** reuse `dashboard.service.js`'s existing
  `getAssignedDeliveries` aggregation (that one is unpaginated and ACTIVE-only, built for the dashboard widget);
  it's a plain `find`+`countDocuments` with its own `ACTIVE`/`HISTORY` scope split, consistent with this
  codebase's established preference (PROGRESS.md, Order Management section) for plain queries over aggregation
  outside `dashboard.service.js`.

**Verified (2026-08-14):** a 37-assertion scripted smoke test (Node native `fetch`, per-session cookie jars,
same pattern as Delivery Assignment's smoke test) against a live dev server covering: the full happy path
(`ASSIGNED -> OUT_FOR_DELIVERY -> ARRIVED -> OTP_VERIFIED -> DELIVERED`), pre-assignment rejection, cross-
executive rejection (403) both for viewing and acting, skip-state rejection (409, both complete-before-start and
verify-before-arrived), OTP hidden from the executive's own response, OTP visible to the manager as plaintext,
resend issuing a genuinely different code that invalidates the old one, wrong-OTP rejection (409 `OTP_INVALID`),
malformed-OTP rejection (400, schema-level), history-vs-active list placement, re-completion rejection (409),
cross-business 404, unauthenticated 401, and wrong-role 403. All 37 passed. `npm run lint` is clean; Prettier
applied to every changed file. `/`, `/my-deliveries`, `/my-deliveries/history`, `/my-deliveries/:id` (with a
real ASSIGNED order), and the manager's `/orders/:id` (showing the new OTP callout) were all confirmed to
server-render (HTTP 200, no error-overlay markers) with a real session cookie — same SSR-only verification level
as every prior phase. **Not verified: interactive browser testing** (no browser automation tool available this
session, same limitation as every phase before it) — the call/navigate buttons' actual device behavior, the OTP
input's shake animation, the sticky action bar's mobile layout, and the stepper's visual states have not been
visually clicked through.

## What's built so far — Proof of Delivery (Photo, Signature, GPS, OTP hardening), complete

Completes Phase 2. Covers everything the "Proof of Delivery" task asked for on top of the existing OTP-only
slice: OTP hashing/rate-limiting/lockout, a real (if currently stubbed) notification dispatch, signature
capture, delivery photo capture backed by object storage (never MongoDB), GPS capture with server-side
plausibility checks, a proof-summary checklist, and — the feature's actual hard requirement — **a delivery
cannot reach `DELIVERED` until OTP + signature + photo + GPS are all present.** Also adds the one remaining way
proof data can change after completion: an authorized administrative correction process.

```
src/server/constants/proofOfDelivery.js               # NEW — GPS_MAX_ACCURACY_METERS/GPS_MAX_DISTANCE_METERS/
                                                        #   PHOTO_MAX_BYTES/SIGNATURE_MAX_BYTES
src/server/constants/notification.js                   # NEW — NOTIFICATION_TYPE/CHANNEL/STATUS, extracted from
                                                        #   Notification.model.js's inline arrays (that model had
                                                        #   zero consumers before this, now it's the OTP-delivery
                                                        #   channel — see notification.service.js)
src/server/constants/otp.js                             # +OTP_MAX_ATTEMPTS (5), +OTP_RESEND_COOLDOWN_SECONDS (45)
src/server/constants/httpStatus.js                      # +TOO_MANY_REQUESTS (429)
src/server/errors/AppError.js                           # +TooManyRequestsError (429), same shape as ConflictError
src/server/config/env.js                                # +CLOUDINARY_URL (optional — storage.service.js falls
                                                        #   back to local disk when unset)
src/server/utils/otp.js                                 # +hashOtpCode/compareOtpCode (bcryptjs)
src/server/utils/geo.js                                 # NEW — haversineDistanceMeters, plain math, no dependency
src/server/utils/proofImage.js                          # NEW — decodeProofImage (data-URI -> {contentType,
                                                        #   buffer}, byte-size enforced), PROOF_IMAGE_DATA_URI_
                                                        #   PATTERN shared by both validation files
src/server/services/storage.service.js                  # NEW — uploadProofAsset/getSignedProofAssetUrl, two
                                                        #   drivers (Cloudinary / local-disk dev fallback), see
                                                        #   below
src/app/api/v1/proof-assets/serve/route.js               # NEW — GET, HMAC-signed-token-gated, serves the local-
                                                        #   disk driver's files (unreachable when Cloudinary is
                                                        #   configured)
src/server/services/notification.service.js              # NEW — sendOtpNotification: writes a real IN_APP
                                                        #   Notification (message never contains the code) +
                                                        #   dispatchOtpSms/dispatchOtpEmail (console.log stubs —
                                                        #   the two functions to replace with Twilio/SendGrid)
src/server/models/ProofOfDelivery.model.js               # otp.code -> otp.codeHash (bcrypt) +attempts
                                                        #   +lastIssuedAt; photoUrl/signatureUrl -> opaque
                                                        #   photoStorageKey/signatureStorageKey; +photoCapturedAt/
                                                        #   signatureCapturedAt/gpsAccuracyMeters/gpsCapturedAt;
                                                        #   +corrections[] (append-only audit trail)
src/server/models/Notification.model.js                  # now imports its enums from constants/notification.js
                                                        #   instead of inline arrays (no behavior change)
src/server/services/deliveryExecution.service.js         # issueDeliveryOtp: resend cooldown + hashing +
                                                        #   sendOtpNotification; verifyDeliveryOtp: attempt-limit
                                                        #   lockout (429, checked before comparing the code) +
                                                        #   hash compare; +captureDeliveryPhoto/
                                                        #   captureDeliverySignature/captureDeliveryGps (all
                                                        #   OTP_VERIFIED-gated); completeDelivery now hard-
                                                        #   rejects (409 PROOF_INCOMPLETE) unless all four proof
                                                        #   pieces are present
src/server/services/order.service.js                     # getOrder's proofOfDelivery DTO: dropped plaintext
                                                        #   otpCode entirely; photoUrl/signatureUrl are now
                                                        #   freshly-signed URLs generated per-read; +gps object,
                                                        #   +corrections; +correctProofOfDelivery (the admin
                                                        #   correction write)
src/server/validation/deliveryExecution.validation.js    # +captureProofPhotoSchema/captureProofSignatureSchema/
                                                        #   captureGpsSchema (no timestamp field — server always
                                                        #   stamps its own)
src/server/validation/order.validation.js                 # +correctProofOfDeliverySchema (discriminatedUnion
                                                        #   over the 3 correctable fields, mandatory 10+ char
                                                        #   reason)
src/app/api/v1/delivery-executive/deliveries/[id]/proof/{photo,signature,gps}/route.js   # NEW, DELIVERY_EXECUTIVE
src/app/api/v1/orders/[id]/proof/correction/route.js       # NEW, BUSINESS_OWNER + BUSINESS_MANAGER
src/lib/imageResize.js                                    # NEW — canvas-based client-side resize/compress
                                                        #   (~1600px, JPEG q0.8) before any photo is sent
src/components/proofOfDelivery/                          # NEW folder — SignaturePad (canvas + Pointer Events),
                                                        #   PhotoCapture (capture="environment" + preview),
                                                        #   GpsCaptureButton (explicit-tap geolocation),
                                                        #   ProofChecklist (compact + default variants, reused by
                                                        #   both roles), ProofCorrectionModal (manager-only)
src/components/myDeliveries/DeliveryExecutionDetail.jsx   # OTP_VERIFIED branch now shows the checklist + all
                                                        #   three capture components; Complete button disabled
                                                        #   client-side until all three are captured (server is
                                                        #   still authoritative); DELIVERED branch shows the
                                                        #   final checklist
src/components/orders/OrderDetail.jsx                     # Proof of delivery card rewritten: plaintext OTP
                                                        #   callout removed; ProofChecklist added; photo/
                                                        #   signature now render as thumbnails (signed URLs); +GPS
                                                        #   row with a "View on map" link; +corrections history;
                                                        #   +"Correct" button opening ProofCorrectionModal
                                                        #   (visible once status is DELIVERED)
package.json                                              # +cloudinary
.gitignore                                                # +/.local-storage/ (storage.service.js's dev fallback)
```

**Design decisions worth knowing before extending this:**

- **This reverses the earlier "plaintext OTP is intentional" decision**, and does so deliberately, not
  reflexively — the OTP-only section above documented its own exit condition ("if a future session adds
  notification integration and the manager-relay path is no longer needed, hashing becomes viable again"), and
  this task's requirements (a notification system + "never store the OTP as plaintext if avoidable") are exactly
  that condition. `ProofOfDelivery.otp.codeHash` is now a bcrypt hash (`utils/otp.js`'s `hashOtpCode`/
  `compareOtpCode`, same `bcryptjs` dependency already used for passwords); the plaintext code only ever exists
  in memory for the duration of `issueDeliveryOtp`, long enough to hash it and hand it to
  `notification.service.js`. The manager-relay UI/DTO field is gone — a bcrypt hash can't be reversed for
  display, which was the whole reason relay existed.
- **Notification delivery is real code with a dev-only stub at the very last step.** `notification.service.js`'s
  `sendOtpNotification` always writes a persisted `IN_APP` `Notification` when the customer has `linkedUserId`
  (portal access) — and that persisted `message` deliberately never contains the raw digits, so this doesn't just
  relocate the "OTP as plaintext" problem from `ProofOfDelivery` into `Notification`. The actual digits reach the
  customer only through `dispatchOtpSms`/`dispatchOtpEmail`, which are `console.log` stand-ins today (no real
  Twilio/SendGrid credentials exist in `.env.local` — all blank/commented) — those two functions are the exact,
  localized place to swap in a real provider later. Verified live: the smoke test recovers the OTP by reading the
  dev server's own stdout log for the `[DEV SMS]` line, exactly as a developer would in local dev today.
- **OTP is now rate-limited on both ends.** Verification: `otp.attempts` increments on every wrong code and locks
  out (429 `OTP_LOCKED`, checked _before_ even running `compareOtpCode`) at `OTP_MAX_ATTEMPTS` (5) — even the
  correct code is rejected once locked, on purpose, since the only way forward is a fresh code. Issuance:
  `otp.lastIssuedAt` enforces a 45s cooldown (429 `OTP_RESEND_COOLDOWN`) so "mark arrived" can't be spammed to
  endlessly re-notify the customer. Both verified live with a real 5-wrong-then-locked sequence and a real
  46-second wait for the cooldown to clear.
- **Object storage is a two-driver abstraction (`storage.service.js`), not a hard Cloudinary dependency.**
  Cloudinary (`type: "authenticated"` + `sign_url: true`) is the real, production-shaped driver — nothing is
  ever stored as a permanently-public URL, only opaque storage keys (`ProofOfDelivery.photoStorageKey`/
  `signatureStorageKey`), and a signed URL is generated fresh on every read (`order.service.js`'s `getOrder`),
  never cached. Since no Cloudinary account exists yet, an automatic local-disk fallback (gitignored
  `.local-storage/`) keeps the feature fully testable this session: files are served only through
  `proof-assets/serve/route.js`, gated by an HMAC-signed, 5-minute-expiry token (`crypto.timingSafeEqual`, not
  `===`) rather than a static `/public` path — "store securely" holds even without a real provider. Verified
  live: upload, signed read (bytes + correct `Content-Type` round-trip), tampered-signature rejection, expired-
  token rejection, and a path-traversal key attempt were all directly tested against the running dev server.
- **Upload transport is base64-JSON in a normal POST body, not multipart or a presigned direct-to-storage URL** —
  matches this codebase's one existing request-parsing convention (`validateBody`'s `request.json()`).
  `lib/imageResize.js` resizes/compresses every photo client-side (~1600px, JPEG quality 0.8) before it's ever
  sent, so payloads stay small despite base64's ~33% inflation. True presigned direct-to-storage upload would be
  more architecturally correct for a serverless deploy (avoids proxying image bytes through the Next.js server)
  but adds real complexity (a second upload strategy per storage driver) — flagged as a deferred improvement, not
  a silent gap.
- **GPS anti-spoofing is honestly scoped.** A web app has no access to native platform attestation (Android Play
  Integrity, iOS DeviceCheck), so a determined attacker with GPS-spoofing tools on a rooted/jailbroken device
  cannot be stopped from here — full spoofing defense needs a native app, not a browser. What _is_ implemented,
  directly answering "do not allow the delivery executive to manually fake GPS coordinates through request
  payloads": the server stamps its own `gpsCapturedAt` (`new Date()`), never trusting any client-supplied
  timestamp; `captureDeliveryGps` rejects (400) if the device-reported `accuracyMeters` exceeds
  `GPS_MAX_ACCURACY_METERS` (100m); and when the order's delivery address has known coordinates
  (`deliveryAddress.geo`, optional — not every address has them), a haversine distance check
  (`utils/geo.js`) rejects (409 `GPS_IMPLAUSIBLE_LOCATION`) a reading more than `GPS_MAX_DISTANCE_METERS` (3km)
  away. This catches naive payload tampering (typing random/wrong-city coordinates into the request), not a
  sophisticated device-level spoof — verified live with both a low-accuracy rejection and a genuinely
  implausible-distance rejection (Delhi delivery address, GPS reading submitted from San Francisco).
- **Capture is gated to `OTP_VERIFIED` only, not `ARRIVED`.** No new order-status values were added —
  `ORDER_STATUS_TRANSITIONS` (orderStatus.js) is unchanged; photo/signature/GPS are proof-capture sub-steps
  within the existing OTP_VERIFIED state, not new lifecycle states. This also gives a clean, deliberate order:
  verify you're with the right customer first, then collect evidence, then complete.
  `deliveryExecution.service.js`'s new `assertProofMutable` guard (checked by every capture function) also makes
  proof immutable the instant `completedAt` is set — re-capturing after completion is rejected (409
  `PROOF_ALREADY_COMPLETED`) through the normal executive-facing endpoints, verified live.
- **`completeDelivery` is now the feature's actual hard gate** (its opening requirement: "a delivery cannot be
  completed until proof-of-delivery is successfully completed") — it loads the `ProofOfDelivery` doc and builds a
  `missing[]` list (OTP verification / photo / signature / GPS), 409ing with `PROOF_INCOMPLETE` and a message
  naming exactly what's missing if anything is absent. Verified live: calling `complete` immediately after OTP
  verification (before any capture) correctly lists all three missing items; completing only succeeds once all
  four are present.
- **The administrative correction process is Business Owner + Business Manager**, not Owner-only — matches every
  other tenant-admin action in this codebase (customers, staff, orders, payments all use the same pairing; there
  is no Owner-only precedent anywhere to follow instead). It's deliberately **only usable after** `completedAt` is
  set (409 `PROOF_NOT_COMPLETED` otherwise — before completion, the executive's own capture flow is still open
  and a correction isn't needed yet), requires a reason of at least 10 characters, and appends to
  `ProofOfDelivery.corrections[]` (an embedded, append-only array, not a new top-level collection like
  `OrderStatusHistory` — corrections are rare and single-document-scoped, unlike the high-volume, cross-entity-
  queried status history that justified a separate collection there). Verified live: a delivery executive gets
  403 on the correction route, a too-short reason gets 400, a valid correction updates the field and records
  `correctedBy`/`correctedAt`/`reason` in the audit trail, and attempting a correction on an order that hasn't
  reached `DELIVERED` yet is correctly refused.
- **"Update the delivery timeline accordingly" is satisfied without a new collection or status** — the existing
  `OrderStatusHistory` (written only by `changeOrderStatus`, per architecture #8) now gets a descriptive `note`
  on the `OTP_VERIFIED -> DELIVERED` transition ("Proof of delivery completed — OTP verified, signature captured,
  photo captured, GPS recorded"), and the manager's Proof of Delivery card surfaces `ProofOfDelivery`'s own
  capture timestamps directly (no separate proof-specific timeline was built, since photo/signature/GPS capture
  are sub-steps of the existing OTP_VERIFIED state, not new lifecycle transitions worth a parallel audit trail).

**Verified (2026-08-14):** a 37-assertion scripted smoke test (Node native `fetch`, per-session cookie jars, same
pattern as every prior phase) against a live dev server covering the complete flow: OTP issuance + hashing (never
exposed to the executive), immediate-resend cooldown rejection, 5 wrong attempts followed by lockout (even the
correct code rejected while locked), waiting out the cooldown for a genuinely different fresh code, correct-code
verification, `PROOF_INCOMPLETE` before any capture (naming all three missing items), GPS accuracy rejection, GPS
implausible-distance rejection, valid GPS acceptance, photo + signature capture (with a real signed-URL byte
round-trip confirmed), successful completion once all four proof pieces are present, immutability after
completion, the correction route's role gate (403 for a delivery executive), reason-length validation (400), a
successful correction with its audit-trail entry, and correction-before-completion rejection (409
`PROOF_NOT_COMPLETED`). All 37 assertions passed. The object-storage layer was additionally verified in isolation
before being wired into the delivery flow (upload, signed read, tampered-signature rejection, expired-token
rejection, path-traversal-key rejection — 6/6). `npm run lint` is clean; Prettier applied to every new/changed
file. `/orders`, `/orders/:id`, `/my-deliveries`, `/my-deliveries/history`, and `/my-deliveries/:id` were all
confirmed to server-render (HTTP 200, no error-overlay markers) for both roles after these changes — same
SSR-only verification level as every prior phase. **Not verified: interactive browser testing** (no browser
automation tool available this session, same limitation as every phase before it) — actually drawing on the
signature canvas, using the device camera through `PhotoCapture`, and the real browser geolocation permission
prompt have not been visually clicked through; the backend and page-compile checks above are the ceiling of
what's been confirmed.

## What's built so far — Payments (COD + Online via Razorpay), complete

Phase 3. Covers both payment methods end-to-end: COD collection (expected vs collected amount, collector,
timestamp, executive cannot touch the order total), Razorpay online payments (initiate/verify/cancel/webhook,
backend-only verification, duplicate-webhook idempotency), and the Payment History dashboard section + a full
Payments list page.

```
src/server/constants/paymentTransaction.js          # NEW — PAYMENT_TRANSACTION_TYPE (INITIATED/VERIFIED/
                                                        #   FAILED/CANCELLED/WEBHOOK_RECEIVED/COD_COLLECTED) +
                                                        #   SOURCE (CLIENT/WEBHOOK/SYSTEM) — the audit-log entry
                                                        #   shape, distinct from PAYMENT_STATUS (the settlement
                                                        #   outcome, unchanged: PENDING/PAID/FAILED/REFUNDED)
src/server/config/env.js                              # +RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET, all
                                                        #   optional — unset locally means a clear
                                                        #   "not configured" error at call time, not a boot
                                                        #   crash, same pattern as CLOUDINARY_URL
src/server/utils/razorpay.js                          # NEW — plain fetch + Basic Auth REST client
                                                        #   (createRazorpayOrder/fetchRazorpayPayment) +
                                                        #   crypto.createHmac/timingSafeEqual signature
                                                        #   verification (verifyCheckoutSignature for the
                                                        #   Checkout success callback,
                                                        #   verifyWebhookSignature for webhook deliveries) —
                                                        #   deliberately not the `razorpay` npm SDK, see below
src/server/models/Payment.model.js                    # +cod{expectedAmount,collectedAmount,collectedBy,
                                                        #   collectedAt}, +online{gatewayOrderId,initiatedAt,
                                                        #   verifiedAt,cancelledAt,failureReason,failureCode},
                                                        #   +transactions[] (append-only audit log). Existing
                                                        #   gateway/gatewayTransactionId/paidAt fields reused
                                                        #   as-is (now populated for real)
src/server/validation/payment.validation.js           # NEW — zod: collectCodSchema (collectedAmount only —
                                                        #   see below), verifyOnlinePaymentSchema,
                                                        #   listPaymentsQuerySchema
src/server/services/payment.service.js                 # NEW — initiateOnlinePayment, verifyOnlinePayment,
                                                        #   cancelOnlinePayment, handleRazorpayWebhook,
                                                        #   recordCodCollection, listPayments
src/server/services/deliveryExecution.service.js       # +collectCodPayment (COD_COLLECTABLE_STATUSES =
                                                        #   OTP_VERIFIED/DELIVERED) — reuses this file's
                                                        #   existing ownership gate (loadOwnStaffProfile/
                                                        #   loadOwnOrder), delegates the actual write to
                                                        #   payment.service.js's recordCodCollection
src/server/services/order.service.js                   # getOrder()'s payment DTO now includes
                                                        #   currency/gateway/gatewayTransactionId/cod/online/
                                                        #   transactions; collectedBy resolved through the
                                                        #   existing changedByMap batch-user-lookup
src/server/services/dashboard.service.js                # +getPaymentSummary (todaysOnlinePayments/todaysCod/
                                                        #   pendingCod/failedPayments/totalCollected), wired
                                                        #   into getBusinessDashboard as +paymentSummary
src/app/api/v1/orders/[id]/payment/online/{initiate,verify,cancel}/route.js   # NEW, BUSINESS_OWNER/MANAGER
src/app/api/v1/delivery-executive/deliveries/[id]/collect-cod/route.js        # NEW, DELIVERY_EXECUTIVE
src/app/api/v1/webhooks/razorpay/route.js                                     # NEW, public (no withAuth)
src/app/api/v1/payments/route.js                                              # NEW, GET — Payment History list
.env.example                                            # RAZORPAY_* moved out of "reserved for later phases"
                                                        #   into a real documented section; also restored a
                                                        #   CLOUDINARY_URL line this task's first edit
                                                        #   accidentally dropped (caught before committing)
src/lib/razorpayCheckout.js                             # NEW — dynamically loads Razorpay's Checkout.js,
                                                        #   opens the modal, resolves {gatewayOrderId,
                                                        #   gatewayPaymentId, signature} on success or `null`
                                                        #   on dismiss/client-side failure
src/lib/paymentTransaction.js                           # NEW — client-safe label/badge-variant lookup for
                                                        #   Payment.transactions' `type` enum
src/components/orders/OrderDetail.jsx                   # Payment card: +"Collect payment online" button
                                                        #   (initiate -> Checkout -> verify), gateway
                                                        #   reference / COD collected-by display, +transaction
                                                        #   log list. Existing manual payment-status override
                                                        #   select is untouched (still there for admin
                                                        #   corrections, e.g. REFUNDED)
src/components/myDeliveries/DeliveryExecutionDetail.jsx  # Payment card: +"Collect cash" amount input + button
                                                        #   (COD, unpaid, OTP_VERIFIED/DELIVERED only)
src/components/payments/{PaymentTable,PaymentsPage}.jsx  # NEW — Payment History list (filters: method/status/
                                                        #   date range, paginated), mirrors OrdersPage's pattern
src/app/(app)/payments/page.js                          # NEW
src/components/dashboard/PaymentSummary.jsx             # NEW — the 5-metric Payment History dashboard section
src/components/dashboard/BusinessDashboard.jsx           # +Payment history section (PaymentSummary + "View all
                                                        #   payments" link to /payments)
src/components/layout/Sidebar.jsx                        # +Payments nav link (management roles only)
```

**Design decisions worth knowing before extending this:**

- **Razorpay chosen over other gateways** — `.env.example` had already reserved `RAZORPAY_KEY_ID`/
  `RAZORPAY_KEY_SECRET` since Phase 0 scaffolding (a forward-looking placeholder, never previously read by any
  code), and Razorpay is the standard India-first gateway matching this app's INR-only, COD-heavy delivery-business
  domain. Confirmed no other gateway had any placeholder or precedent anywhere in the codebase before choosing.
- **No `razorpay` npm SDK** — `utils/razorpay.js` is plain `fetch` (Basic Auth) for the two REST calls (create
  order, fetch payment) plus `crypto.createHmac`/`timingSafeEqual` for both signature checks, mirroring
  `storage.service.js`'s existing HMAC-signed local-asset-URL pattern exactly. Adding a dependency to wrap two
  REST calls and a signature comparison didn't clear this codebase's "new libraries beyond the stack spec, justified"
  bar (PROGRESS.md architecture #2) the way `zod`/`jose`/`bcryptjs` did.
- **Two independent secrets, two independent verification paths.** `RAZORPAY_KEY_SECRET` verifies the Checkout
  success callback's signature (`HMAC_SHA256(order_id|payment_id, key_secret)` — Razorpay's official documented
  client-verification flow); `RAZORPAY_WEBHOOK_SECRET` verifies webhook deliveries (`HMAC_SHA256(raw_body,
webhook_secret)`, configured separately in the Razorpay dashboard). **The frontend's role is only to relay what
  Razorpay's own servers signed** — `verifyOnlinePayment` never trusts the checkout response by itself, it (1)
  recomputes the signature server-side and (2) makes a live follow-up call to Razorpay's Payments API to confirm
  the payment is actually `captured` for the expected amount against the expected gateway order, before ever
  setting `Payment.status = PAID`. This is what "payment verification must happen on the backend" means concretely
  in this codebase, not just an incidental design choice.
- **The webhook is the authoritative source of truth**, not the client verify call — a shopper who pays and then
  closes the tab/loses connectivity before the verify request completes is still correctly marked PAID once
  Razorpay's `payment.captured` webhook arrives. Tenant scoping for the webhook (which has no session/JWT — it's a
  server-to-server callback) comes from `notes.businessId`/`notes.paymentId`, embedded by us in the Razorpay order
  at `initiateOnlinePayment` time and echoed back by Razorpay in the webhook payload — this is deliberately how the
  `tenantScope` Mongoose plugin's "every guarded query must have a real `businessId` filter" invariant
  (PROGRESS.md architecture #7 layer 3) stays honestly satisfied for a request that has no authenticated user,
  rather than being special-cased around.
- **Duplicate webhooks are deduped with a single atomic `findOneAndUpdate`** conditioned on
  `transactions.eventId` not already present (dedupe key: `${event}:${gatewayPaymentId}`, since a given payment can
  only genuinely capture or fail once) — a second delivery of the same event matches no document and is a
  documented no-op, correct even under concurrent/racing delivery (no read-then-write gap). `payment.failed`
  additionally requires `status != PAID` in the same atomic filter, so a late-arriving/reordered failure webhook can
  never downgrade an already-settled payment. Verified live with a synthetic self-signed webhook payload (see
  Verified section below) — full coverage without needing a real Razorpay sandbox account.
- **"The delivery executive must not be able to change the order total" is structural, not a runtime check.**
  `collectCodSchema` (validation/payment.validation.js) accepts exactly one field, `collectedAmount`; extra fields
  in the request body (`amount`, `totalAmount`, `expectedAmount`, …) are silently stripped by zod's default
  unknown-key behavior before the service layer ever sees them. `recordCodCollection` (payment.service.js) always
  reads the real total from the existing `Payment.amount` (set once, at order creation, in
  `order.service.js:createOrder`) into `cod.expectedAmount` — there is no code path from a collect-cod request to
  the order total. Verified live by deliberately sending `{collectedAmount, amount:1, totalAmount:1,
expectedAmount:1}` and confirming the order total and `cod.expectedAmount` were unaffected.
- **COD collection is executive-facing, gated to `OTP_VERIFIED`/`DELIVERED`** — the same trust boundary Proof of
  Delivery's photo/signature/GPS capture already uses (the executive has confirmed they're genuinely with the
  customer via OTP before any evidence/money changes hands in the system). It's independent of `completeDelivery`'s
  proof-gate — an executive can collect cash before or after tapping "Complete delivery". A second collection
  attempt on an already-PAID COD order is rejected (409 `ALREADY_COLLECTED`) rather than silently overwriting —
  verified live.
- **The pre-existing manual payment-status override** (`PATCH /orders/:id/payment`, Business Owner/Manager, from
  Order Management) was deliberately left untouched — it's still the way to record a REFUND or fix a genuine
  mistake, and doesn't conflict with the new COD/online flows since they all write to the same `Payment` document.
  Verified live that it still works correctly after a COD collection.
- **Top-level `Payment.status` stays the single settlement source of truth** (PENDING/PAID/FAILED/REFUNDED,
  unchanged from Order Management) — used everywhere already (dashboard, order list filter, payments list filter).
  The new `online`/`cod` nested objects and `transactions[]` array add richer _lifecycle_ detail (initiated,
  verified-via-what, cancelled, collected-by-whom) without duplicating or replacing that existing contract. Payment
  History's "today's online payments"/"today's COD" are genuinely time-scoped (`paidAt >= startOfDay`); "pending
  COD"/"failed payments"/"total collected" are running totals with no date filter — matching how the task phrased
  each metric, not treated as uniformly "today's".
- **Cancelled ≠ Failed.** Closing the Razorpay Checkout modal without paying (`lib/razorpayCheckout.js`'s
  `ondismiss`) or the gateway's own client-side `payment.failed` event both resolve to `null` from
  `openRazorpayCheckout` and are reported to `POST .../payment/online/cancel`, which only appends a `CANCELLED`
  transaction log entry — `Payment.status` deliberately stays `PENDING` (not `FAILED`) since the same Razorpay
  order can still be retried. A _real_ failure (`Payment.status = FAILED`) only ever comes from the authoritative
  webhook's `payment.failed` event, never from anything the frontend reports about itself.
- **No new dashboard duplication**: the existing `MetricsGrid` tiles (`todaysRevenue`, `codPendingAmount`) were left
  as-is rather than folded into the new `paymentSummary` — they serve the general ops-at-a-glance grid, while
  `PaymentSummary` is a dedicated section with count+amount pairs per metric, matching the task's specific 5-item
  list. `GET /dashboard/business` now returns both `metrics` and `paymentSummary` side by side.

**Verified (2026-08-14):** three separate live smoke-test scripts run against a real dev server (Node native
`fetch`, per-session cookie jars, same pattern as every prior phase):

1. **Payment flow (38/38 assertions)**: full COD lifecycle (collect-before-OTP rejected 409, collect after OTP
   verification with a deliberate short amount, `cod.expectedAmount`/`totalAmount` unaffected by smuggled extra
   fields, `collectedByName` resolved, transaction log entry present, duplicate collection rejected 409
   `ALREADY_COLLECTED`); online payment `initiate` fails gracefully (409 `PAYMENT_GATEWAY_NOT_CONFIGURED`) with no
   real Razorpay account configured, and a delivery executive is correctly 403'd from the manager-only online-payment
   routes; webhook route rejects both a garbage signature and a missing signature (400); the dashboard's
   `paymentSummary` and the `/payments` list both correctly reflect the COD collection; a second business sees zero
   payments and a 404 on the first business's order (tenant isolation); the pre-existing manual payment-status
   override still works.
2. **Webhook idempotency/tenant-scoping in isolation (16/16 assertions)**: since no real Razorpay sandbox account
   exists, a synthetic payload was self-signed with a temporary `RAZORPAY_WEBHOOK_SECRET` (reverted after the test)
   — confirmed tampered/missing signatures are rejected (400), a valid `payment.captured` event flips the payment
   to `PAID` with the gateway transaction id stored and exactly one transaction log entry recorded, an exact
   duplicate delivery of the same event is a genuine no-op (still exactly one log entry, `handled: false`), a
   late/reordered `payment.failed` for the same payment cannot downgrade an already-PAID payment, and a webhook
   referencing an unknown payment id is handled gracefully with no crash.
3. **SSR + env-revert sanity (7/7 assertions)**: confirmed `.env.local`'s temporary webhook secret was fully
   reverted (gateway reports unconfigured again), and `/payments`, `/orders`, `/orders/:id`, and `/` all
   server-render (HTTP 200, no error-overlay markers) with a real session cookie — same SSR-only verification level
   as every prior phase.

`npm run lint` is clean; Prettier applied to every new/changed file. **Not verified: interactive browser testing**
(no browser automation tool available this session, same limitation as every phase before it) — the "Collect
payment online" button's real Razorpay Checkout modal (impossible to fully test without a real Razorpay test-mode
account; the gateway-unreachable/not-configured path is what's actually exercised above), the "Collect cash" form on
the mobile delivery-execution screen, the Payments list page's filters, and the dashboard's new Payment History
section have not been visually clicked through.

**Gotcha hit this session, not code-related:** the local dev environment's Turbopack persistent cache
(`.next/`) corrupted itself multiple times mid-session (`Failed to open database`, `range start index … out of
range`, and transient route 404s that a route file inspection confirmed were NOT missing/broken) — most likely
OneDrive's background file sync racing with Turbopack's cache writes, since this project directory lives under
`OneDrive\Desktop`. Each time, `rm -rf .next` + a full dev-server restart fixed it immediately and the affected
routes then worked correctly. If this recurs, it is very unlikely to be a real routing/code bug — verify with a
clean `.next` before assuming otherwise. Moving the project out of the OneDrive-synced folder (or excluding
`.next/` from OneDrive sync) would likely eliminate this permanently, but is a local environment change, not
something this session could make.

## What's built so far — Notifications (Phase 4, in-app only), complete

Covers the 9 notifiable events the task specified (order created/assigned, delivery started/executive arrived/
OTP generated/completed/attempt failed, payment received/failed), a real in-app notification center (list,
unread count, mark-one-read, mark-all-read), and an architecture that lets a real external channel (Email/SMS/
Push) be added later without touching any of the event-trigger call sites. SMS/WhatsApp were deliberately **not**
wired to a real provider — no credentials exist and there's no delivery plan, per this task's own explicit
instruction; only the already-existing dev-console OTP stubs (`dispatchOtpSms`/`dispatchOtpEmail`, Phase 2)
touch real digits.

```
src/server/constants/notification.js               NOTIFICATION_TYPE gained DELIVERY_STARTED/DELIVERY_ARRIVED/
                                                        DELIVERY_COMPLETED (one enum value per event, for the
                                                        notification center's per-type badge/label); the old
                                                        unused ORDER_STATUS_CHANGED was removed (had zero
                                                        callers, superseded by the specific per-transition types)
src/server/services/notification.service.js         +createNotification/dispatchNotification/notifyMany (the
                                                        generic single-recipient write path + channel-dispatch
                                                        extension point), +getBusinessManagementUserIds,
                                                        +notifyOrderCreated/notifyOrderStatusChange/
                                                        notifyPaymentReceived/notifyPaymentFailed (the 8 events
                                                        besides OTP), +listMyNotifications/
                                                        getUnreadNotificationCount/markNotificationRead/
                                                        markAllNotificationsRead (the notification center's
                                                        read/write side). sendOtpNotification (Phase 2) is
                                                        untouched — already live-verified, and its raw-code SMS/
                                                        email dispatch doesn't fit the generic shape
src/server/validation/notification.validation.js    NEW — listNotificationsQuerySchema
src/server/services/order.service.js                createOrder: orderNumber hoisted out of the transaction
                                                        closure so it's readable afterward; +notifyOrderCreated
                                                        call after the transaction commits
src/server/services/orderStateMachine.service.js     changeOrderStatus: order hoisted out of the transaction
                                                        closure the same way; +notifyOrderStatusChange call after
                                                        the transaction commits — the one place that needs to
                                                        know "which transitions are notification-worthy"
src/server/services/payment.service.js               +notifyPaymentReceived calls in recordCodCollection and
                                                        verifyOnlinePayment's success path; handleRazorpayWebhook's
                                                        payment.captured branch now pre-reads the payment's status
                                                        before updating (wasAlreadyPaid) so a captured webhook
                                                        arriving after the client already verified the same
                                                        payment doesn't fire a second PAYMENT_RECEIVED — the
                                                        transaction-log append still happens either way;
                                                        payment.failed branch now calls notifyPaymentFailed
src/app/api/v1/notifications/route.js                NEW — GET (list, unreadOnly filter, paginated)
src/app/api/v1/notifications/unread-count/route.js   NEW — GET (lightweight, for the bell's poll)
src/app/api/v1/notifications/[id]/read/route.js      NEW — PATCH (mark one read)
src/app/api/v1/notifications/mark-all-read/route.js  NEW — POST (bulk mark read)
src/lib/notificationType.js                          NEW — client-safe label/badge-variant lookup
src/components/notifications/NotificationBell.jsx    NEW — Topbar dropdown, 20s unread-count poll (same
                                                        interval/pattern as the Delivery Executive dashboard),
                                                        preview list, mark-read-on-click, mark-all-read
src/components/notifications/NotificationsPage.jsx   NEW — full list page (All/Unread toggle, pagination, per-
                                                        row mark-read), mirrors PaymentsPage.jsx's layout pattern
src/app/(app)/notifications/page.js                  NEW
src/components/layout/Topbar.jsx                     +NotificationBell, next to the user/business label
src/components/layout/Sidebar.jsx                    +Notifications nav link (ungated — every role, including
                                                        Customer, can be a notification recipient)
```

**Design decisions worth knowing before extending this:**

- **One Notification row per recipient**, not a recipient array — matches `sendOtpNotification`'s existing
  shape, keeps `recipientUserId` a plain required field, and makes "my unread notifications" a trivial query.
  Multi-recipient events (e.g. order created) fan out via `notifyMany`, one `createNotification` call per unique
  recipient.
- **Recipients are computed per event, not hardcoded to one role.** Every Business Owner/Manager for the tenant
  except whoever performed the action (no self-notifying your own click) via `getBusinessManagementUserIds`;
  the linked customer, if `Customer.linkedUserId` is set (most customers have no portal account, so this is
  often a no-op — harmless); and, for the ASSIGNED transition specifically, the newly-assigned delivery
  executive. `PAYMENT_FAILED` is deliberately only fired from the Razorpay webhook's `payment.failed` event,
  never from a client-reported cancel/dismiss — same "cancelled ≠ failed, only the webhook is authoritative"
  rule the Payments phase already established.
- **The channel-dispatch architecture is real but minimal.** `dispatchNotification` switches on
  `Notification.channel`; `IN_APP` marks the row `SENT` immediately (persisting it *is* the delivery — no
  outbound call needed), and there is deliberately no `EMAIL`/`SMS`/`PUSH` branch yet (left `PENDING`, never
  faked as `SENT`). Wiring a real provider later means adding one branch in that single function — every
  `notifyXxx` event function and every call site stays unchanged, which is what "architecture so external
  channels can later be added" means concretely here.
- **`orderStateMachine.service.js`'s `changeOrderStatus` is the single trigger point for 5 of the 9 events**
  (assigned/started/arrived/completed/attempt-failed) via `notifyOrderStatusChange`, keyed by `toStatus` —
  consistent with architecture decision #8 (it's already the only function allowed to write `Order.status`).
  `ORDER_CREATED` isn't a status transition (orders start at `PENDING`) so it's triggered directly from
  `order.service.js`'s `createOrder` instead. Both required hoisting a `let` variable out of the surrounding
  `withOptionalTransaction` closure so the final document is still reachable afterward — a small, deliberate
  change, not a refactor of the transaction/compensating-delete logic itself, which is untouched.
- **The webhook's `wasAlreadyPaid` guard is the one genuinely new piece of race-handling.** Before this,
  `verifyOnlinePayment`'s own idempotent early-return already prevented the reverse race (a client verify call
  landing after the webhook already settled the payment). The new guard covers the other direction: a
  `payment.captured` webhook landing *after* the payment was already marked PAID some other way (client verify,
  or in the live smoke test, a manual admin override) still gets its transaction-log entry appended (an
  independent webhook confirmation is worth recording) but does not fire a second `PAYMENT_RECEIVED`
  notification. Verified live with a synthetic self-signed webhook (see below) — this exact scenario doesn't
  arise with a real Razorpay sandbox account in a quick local test, so it needed to be deliberately constructed.
- **Every `notifyXxx` function never throws** — same contract as `sendOtpNotification`. A notification failing
  to persist must never roll back or block the order/payment operation that triggered it.

**Verified (2026-08-14):** three live smoke-test scripts against a running dev server (Node native `fetch`,
per-session cookie jars, same pattern as every prior phase):

1. **Core event + notification-center flow (24/24 assertions):** registered a business owner, a customer with
   portal access (`register-customer`, so `linkedUserId` gives a real recipient to observe), and a delivery
   executive; walked an order through create → assign → start → arrive, confirming `ORDER_CREATED`,
   `ORDER_ASSIGNED` (both the customer *and* the executive received it), `DELIVERY_STARTED`, `DELIVERY_ARRIVED`,
   and `DELIVERY_OTP_ISSUED` all landed in the customer's notification list with the right `relatedOrderId`;
   confirmed the full notification shape (title/message/type/relatedOrderId/isRead/createdAt), `unread-count`,
   mark-one-read (and that it's excluded from a subsequent `unreadOnly=true` list), and mark-all-read (count
   drops to 0).
2. **Completion + payment + failure + tenant isolation (18/18 assertions):** recovered the real OTP from the
   dev server's own `[DEV SMS]` console line (same technique Phase 2's own tests use), verified it, captured
   photo/signature/GPS, completed the delivery, and collected COD — confirmed `DELIVERY_COMPLETED` and
   `PAYMENT_RECEIVED` (with the collected amount in the message) both landed; on a second order, walked
   `OUT_FOR_DELIVERY → DELIVERY_ATTEMPTED` via the manager-only generic status endpoint and confirmed
   `DELIVERY_ATTEMPT_FAILED`; registered a second, unrelated business and confirmed its owner sees exactly 0
   notifications (tenant isolation).
3. **Razorpay webhook scenarios (16/16 assertions):** since no real Razorpay account exists, a synthetic
   `payment.captured`/`payment.failed` payload was self-signed with a temporary `RAZORPAY_WEBHOOK_SECRET`
   (added to `.env.local`, dev server restarted, test run, secret reverted, server restarted again — reverted
   secret confirmed absent afterward) — the payment's `online.gatewayOrderId` (normally set by
   `initiateOnlinePayment`, which needs real gateway credentials) was written directly via a raw MongoDB update
   as test-fixture setup only, no application code involved. Confirmed a genuinely new `payment.captured` event
   fires `PAYMENT_RECEIVED` exactly once; a `payment.captured` event arriving for a payment already marked PAID
   by another path is still `handled: true` but fires **zero** additional `PAYMENT_RECEIVED` notifications (the
   `wasAlreadyPaid` guard); and a `payment.failed` event fires `PAYMENT_FAILED`.

`npm run lint` is clean; Prettier applied to every new/changed file. **Not verified: interactive browser
testing** (no browser automation tool available this session, same limitation as every phase before it) — the
notification bell's dropdown open/close, click-outside handling, and the full `/notifications` page's filter
toggle have not been visually clicked through.

## What's built so far — Live Tracking (Phase 5), complete

Covers the 10-point spec: periodic location capture only while a Delivery Executive has an active delivery
(never while off duty), location updates sent securely and associated with the executive's active work, a
Business Owner/Manager view of active deliveries + latest known location, rate limiting + a battery-conscious
capture interval, no customer-facing location exposure, no false real-time claims, and an architecture that
stays swap-in-ready for a future WebSocket/SSE push without adding one now.

```
src/server/constants/tracking.js                    NEW — LOCATION_MIN_INTERVAL_SECONDS (20, server-side rate
                                                        limit), LOCATION_MAX_ACCURACY_METERS (1000, looser than
                                                        proof-of-delivery's 100m — this is a background reading,
                                                        not evidence), LOCATION_STALE_AFTER_MINUTES (5)
src/lib/tracking.js                                  NEW — client-safe mirror: capture interval (30s),
                                                        tracking-status poll interval (30s), live-tracking page
                                                        poll interval (15s), stale threshold
src/server/models/DeliveryStaff.model.js             +currentLocation (geoPointSchema)/locationAccuracyMeters/
                                                        locationUpdatedAt — a single denormalized "latest known
                                                        position", not a ping-history collection (see below);
                                                        replaces the Phase-0-era comment that had explicitly
                                                        deferred this field to Phase 5
src/server/validation/tracking.validation.js         NEW — updateLocationSchema (latitude/longitude/
                                                        accuracyMeters, same shape as deliveryExecution.
                                                        validation.js's captureGpsSchema, no client timestamp)
src/server/services/deliveryExecution.service.js     loadOwnStaffProfile is now exported (was private) so
                                                        tracking.service.js can reuse the same ownership-scoping
                                                        helper every other executive-facing action already uses
src/server/services/tracking.service.js              NEW — getMyTrackingStatus (cheap "do I have an active
                                                        delivery" poll target), updateMyLocation (executive
                                                        write: re-derives active-delivery state server-side,
                                                        enforces the accuracy ceiling and the rate-limit
                                                        cooldown), listActiveDeliveryLocations (manager read:
                                                        every active delivery + assigned executive's latest
                                                        location, unpaginated)
src/app/api/v1/delivery-executive/location/route.js         NEW — POST, DELIVERY_EXECUTIVE only
src/app/api/v1/delivery-executive/tracking-status/route.js  NEW — GET, DELIVERY_EXECUTIVE only
src/app/api/v1/tracking/active-deliveries/route.js           NEW — GET, BUSINESS_OWNER/BUSINESS_MANAGER only
src/components/tracking/LocationTracker.jsx          NEW — mounted once in AppShell (every authenticated page,
                                                        not just the dashboard). No-ops entirely for non-
                                                        executive roles. Polls tracking-status; only calls
                                                        navigator.geolocation (getCurrentPosition on an interval,
                                                        not watchPosition) while hasActiveDelivery is true; shows
                                                        a small fixed "Sharing location for active delivery"
                                                        pill for transparency while actively sending
src/components/layout/AppShell.jsx                   +LocationTracker (renders null for every non-executive
                                                        role/page, so this is a no-op addition everywhere else)
src/components/tracking/LiveTrackingTable.jsx,        NEW — the Business Owner/Manager view: delivery executive /
  LiveTrackingPage.jsx                                  order / customer / status / last updated / latest
                                                        location columns, "View on map" link (same
                                                        `google.com/maps?q=` pattern OrderDetail.jsx's proof-of-
                                                        delivery GPS card already uses), a "Stale" badge past
                                                        LOCATION_STALE_AFTER_MINUTES, 15s poll
src/app/(app)/live-tracking/page.js                  NEW
src/components/layout/Sidebar.jsx                    +Live Tracking nav link (management roles only)
src/components/dashboard/BusinessDashboard.jsx        +"View live tracking →" link on the existing Active
                                                        deliveries section header (that table itself is
                                                        untouched — it's a working, already-verified 10-item
                                                        digest; the full location view lives on the new page)
```

**Design decisions worth knowing before extending this:**

- **One denormalized "current location" per executive, not a ping-history collection.** An executive can be
  `OUT_FOR_DELIVERY` on more than one order at once (batch deliveries — `deliveryAssignment.service.js`'s
  least-busy-first sorting already assumes this is possible), so a single physical position naturally applies to
  every one of their currently-active deliveries; there's no meaningful per-order location to store separately.
  `DeliveryStaff.currentLocation`/`locationAccuracyMeters`/`locationUpdatedAt` are simply overwritten by every
  accepted ping (`tracking.service.js`'s `updateMyLocation`), and the manager view joins Order → DeliveryStaff at
  read time to attach that latest position to every active order the executive is currently carrying — this is
  what "associate location updates with the active delivery" means concretely here, resolved at read time rather
  than frozen onto one order id at write time (which would go stale the instant a second order gets assigned).
- **"Do not track while off duty" is enforced twice, not just by the client choosing not to send updates.**
  Client: `LocationTracker.jsx` polls `GET /delivery-executive/tracking-status` and only ever calls
  `navigator.geolocation` — which wakes the device's location hardware — once that reports an active delivery;
  off-duty state never reaches the geolocation API at all, not merely "isn't persisted." Server:
  `updateMyLocation` independently re-derives "does this executive actually have an active delivery" from `Order`
  on every single write and rejects with 409 `NO_ACTIVE_DELIVERY` otherwise, so a tampered or replayed client
  request can't persist a location either. Verified live: a location POST is rejected before any assignment
  exists, accepted once the order is `ASSIGNED`, and rejected again immediately after the order is cancelled.
- **Rate limiting is the same plain DB-field-cooldown shape as the existing OTP resend cooldown**
  (`deliveryExecution.service.js`'s `issueDeliveryOtp`), not a new in-memory token bucket or an added rate-
  limiting library — an in-memory limiter wouldn't reliably survive across separate serverless invocations
  anyway (PROGRESS.md's hosting section flags this app for serverless deployment), and this codebase has already
  solved "reject if it's too soon since the last one" this exact way. `LOCATION_MIN_INTERVAL_SECONDS` (20s) is
  comfortably below the client's own capture interval (30s), so this should essentially never fire in normal
  operation — it exists as defense-in-depth, same as the OTP cooldown. Verified live: an immediate second ping
  gets 429 `LOCATION_UPDATE_TOO_FREQUENT`; the manager view reflects the first (accepted) reading, not a
  partially-applied second write.
- **Battery-conscious is a client-side design choice, not a config flag**: `LocationTracker.jsx` uses
  `getCurrentPosition` on a 30s interval rather than `watchPosition` (continuous high-frequency updates), and
  passes `enableHighAccuracy: false` so the browser can use coarser network/Wi-Fi positioning instead of forcing
  a GPS-chip lock every cycle. This mirrors the GPS proof-of-delivery section's already-honest scoping of what a
  browser can and can't do — full background tracking (continuing after the tab/app is closed) would need a
  native app or a Service Worker with a background-sync permission, out of reach for this web app, same
  boundary already documented for GPS anti-spoofing.
- **No customer-facing code path reads a delivery executive's location, anywhere.** `listActiveDeliveryLocations`
  backs a `BUSINESS_OWNER`/`BUSINESS_MANAGER`-only route (`withRole`); `DeliveryStaff.currentLocation` is never
  added to `deliveryStaff.service.js`'s `sanitizeDeliveryStaff` (the DTO every staff-management endpoint returns)
  and no `CUSTOMER`-reachable route anywhere in the codebase touches `tracking.service.js`. This is deliberately
  structural, not a runtime permission check that could be missed on a future endpoint — there is simply no
  function call from a customer request into the location fields. If a business ever wants to expose an
  executive's location to the customer for one specific order, that would be a new, explicitly-scoped read
  (e.g. "share live location for this delivery" toggled per-order), not a loosening of this file's access.
- **"Do not claim real-time precision" shows up as two separate pieces of UI, not a disclaimer.** The Live
  Tracking page always renders the reading's actual capture time (`formatDateTime`) plus its age ("Xm ago") next
  to the coordinates, and flags anything older than `LOCATION_STALE_AFTER_MINUTES` (5) with a visible "Stale"
  badge; the page's own subtitle says "last known location... not a live feed." Nothing in the UI says "live" or
  "current" anywhere.
- **Deliberately still polling, not WebSockets/SSE** — same tradeoff already made for the Delivery Executive
  dashboard and the notification bell (PROGRESS.md, Delivery Assignment / Notifications sections), and this
  task's own instruction not to add sockets unless necessary. What's specifically kept "ready" for a later push
  upgrade: `listActiveDeliveryLocations` and `getMyTrackingStatus` are plain functions returning a snapshot, with
  no coupling to the polled-GET transport calling them — a future SSE/WS layer would call
  `listActiveDeliveryLocations` after each accepted write in `updateMyLocation` and push the result, with no
  change needed to either function or their response shape.
- **New route surface follows the two existing conventions rather than inventing a third.** Executive-only
  actions live under `delivery-executive/...` (matches `deliveries/[id]/proof/gps`, etc.); the one manager-facing
  read is its own unpaginated resource (`tracking/active-deliveries`), same reasoning already used for
  `delivery-staff/available` — an operational live-ops view wants everything active at once, not a paged table.

**Verified (2026-08-15):** a 28-assertion scripted smoke test (Node native `fetch`, per-session cookie jars, same
pattern as every prior phase) against a live dev server covering: tracking-status false and location-POST
rejected (409 `NO_ACTIVE_DELIVERY`) before any assignment exists; unauthenticated (401), wrong-role executive
(403 on the manager read), and wrong-role manager (403 on the executive write) rejection; tracking-status flips
true immediately after assignment; a valid location ping is accepted; an immediate second ping is rate-limited
(429 `LOCATION_UPDATE_TOO_FREQUENT`); an overly-inaccurate ping is rejected (400); the manager's
`/tracking/active-deliveries` response has the correct executive name, customer name, status, and the latest
*successfully-recorded* location (not the rate-limited one) with a `lastUpdatedAt` stamp; a second, unrelated
business sees zero active deliveries (tenant isolation); and after the order is cancelled, tracking-status flips
back to false, a further location POST is rejected again (409), and the order disappears from the active-
deliveries list. All 28 assertions passed. `npm run lint` is clean; Prettier applied to every new/changed file.
`/live-tracking` and `/` were confirmed to server-render (HTTP 200, no error-overlay markers) with a real session
cookie — same SSR-only verification level as every prior phase.

**Gotcha hit this session:** the first smoke-test run showed 3 failures (rate-limit never triggered, and the
manager view showed `location: null` even after a successful-looking `200` write) that looked like real service
bugs but weren't — the already-running dev server had registered the `DeliveryStaff` Mongoose model (via
`mongoose.models.DeliveryStaff || mongoose.model(...)`) *before* `currentLocation`/`locationAccuracyMeters`/
`locationUpdatedAt` were added to the schema. That caching idiom exists specifically so Next.js hot-reloading a
model file doesn't throw "Cannot overwrite model once compiled," but it also means it silently keeps serving the
*old* compiled schema across a hot reload if the schema itself changed — writes to the new fields succeeded
against the in-memory JS object (so the API response looked correct) but were never actually persisted, since
they weren't schema-registered paths. A full dev-server process restart (not just a file save) fixed it
immediately and every assertion passed. **Any time a Mongoose schema gains/renames a field, restart the dev
server before testing** — hot reload alone is not enough, and the symptom (writes "succeed" but don't stick, or
silently vanish on the next read) can easily be mistaken for a service-layer logic bug.

## What's built so far — AI-Assisted Complaint Classification (Phase 7, first slice), complete

Business Owner and Business Manager only — no customer-facing portal exists yet (`ROLES.CUSTOMER` is only ever
touched by `auth.service.js`'s registration path), so complaint logging is staff-entered on a customer's behalf,
same scoping precedent as every other management feature. **Explicitly not a chatbot** (AGENTS.md's own
instruction for this task) — one bounded, structured classification call per complaint, nothing conversational.

```
src/server/constants/complaint.js                    # COMPLAINT_CATEGORY/PRIORITY/SENTIMENT/STATUS,
                                                        #   AI_ANALYSIS_STATUS (PENDING/COMPLETED/FAILED/
                                                        #   UNAVAILABLE — deliberately separate from
                                                        #   COMPLAINT_STATUS, the human resolution workflow)
src/server/models/Complaint.model.js                   # businessId/customerId/orderId(optional)/submittedBy/
                                                        #   description/status/resolutionNotes/aiAnalysis
                                                        #   subdocument (all fields nullable except its own
                                                        #   `status`) — tenantScope-plugged like every other
                                                        #   tenant collection
src/server/validation/complaint.validation.js          # zod: create/list-query/set-status, plus
                                                        #   aiComplaintAnalysisSchema — the contract the AI's
                                                        #   response must satisfy before it's ever persisted
src/server/utils/anthropicClient.js                    # lazy Anthropic client + isAiConfigured() — same
                                                        #   optional-external-integration pattern as
                                                        #   storage.service.js (Cloudinary) / utils/razorpay.js
src/server/services/complaintClassifier.service.js     # classifyComplaint(description) — the actual AI call
                                                        #   (claude-opus-5 by default, model name /
                                                        #   env.ANTHROPIC_MODEL/, structured JSON output via
                                                        #   output_config.format, 15s request timeout, adaptive
                                                        #   thinking left on at "low" effort). NEVER throws —
                                                        #   every failure mode (no key, network error, safety
                                                        #   refusal, malformed JSON, schema mismatch) resolves to
                                                        #   a {status, ...} result object the caller stores as-is
src/server/services/complaint.service.js               # createComplaint (runs classifyComplaint synchronously
                                                        #   right after the insert — no background-job infra
                                                        #   exists yet, same as Cloudinary/Razorpay calls
                                                        #   elsewhere), listComplaints/getComplaint (status/
                                                        #   category/priority filters, plain follow-up queries
                                                        #   to resolve Customer/Order/User refs — no .populate()
                                                        #   on tenant-scoped models, established pattern),
                                                        #   setComplaintStatus, retryComplaintAiAnalysis
src/app/api/v1/complaints/route.js                      # GET (list), POST (create)
src/app/api/v1/complaints/[id]/route.js                  # GET (detail)
src/app/api/v1/complaints/[id]/status/route.js            # PATCH — resolution workflow (status + notes)
src/app/api/v1/complaints/[id]/retry-analysis/route.js    # POST — re-run AI classification (the escape hatch
                                                        #   for a complaint logged while AI was down/misconfigured)
src/lib/complaint.js                                    # client-safe status/category/priority/sentiment label
                                                        #   and badge-variant lookups
src/components/complaints/                              # ComplaintsPage, ComplaintTable, ComplaintListSkeleton,
                                                        #   ComplaintFormModal (CustomerPicker + an order picker
                                                        #   that only fetches once a customer is selected),
                                                        #   ComplaintDetail (description + resolution-status
                                                        #   form), ComplaintStatusBadge, AiAnalysisCard (the "AI
                                                        #   Analysis" section this task explicitly specified —
                                                        #   Category/Priority/Recommended Action, plus Sentiment,
                                                        #   with a Retry button on FAILED/UNAVAILABLE)
src/app/(app)/complaints/page.js, [id]/page.js
src/components/layout/Sidebar.jsx                        # +Complaints nav link (management roles only)
package.json                                             # +@anthropic-ai/sdk
src/server/config/env.js, .env.example, .env.local       # +ANTHROPIC_API_KEY (optional), ANTHROPIC_MODEL
                                                        #   (default claude-opus-5) — never sent to the client
```

**Design decisions worth knowing before extending this:**

- **AI failure is a normal, expected state, not an error path.** `aiAnalysis.status` (`PENDING`/`COMPLETED`/
  `FAILED`/`UNAVAILABLE`) is completely independent of `Complaint.status` (the `OPEN`/`IN_PROGRESS`/`RESOLVED`/
  `CLOSED` resolution workflow) — a complaint can be created, listed, viewed, filtered, and resolved with zero
  regard for whether its AI analysis ever succeeded. `classifyComplaint` is structurally incapable of throwing:
  every branch (missing API key, network/timeout error, `stop_reason: "refusal"`, non-JSON response, a JSON
  response that fails `aiComplaintAnalysisSchema`) returns a plain result object instead of raising, so
  `complaint.service.js` never needs a try/catch around the AI call and a complaint can never fail to save
  because the model was unavailable — verified live by creating a complaint with no `ANTHROPIC_API_KEY` set at
  all (this session's dev/test env has none): it saved instantly with `aiAnalysis.status: "UNAVAILABLE"` and a
  human-readable `error` message, fully listable/viewable/resolvable afterward.
- **The AI response is validated twice, on purpose.** `output_config.format` (structured outputs) constrains the
  Claude Opus 5 response to `COMPLAINT_ANALYSIS_SCHEMA` at the API layer, but `complaintClassifier.service.js`
  independently re-validates the parsed JSON against `aiComplaintAnalysisSchema` (the same zod schema, hand-
  written, not derived from the API schema) before ever assigning it to `complaint.aiAnalysis` — this is the
  literal "backend must validate the AI response before storing it" requirement from AGENTS.md, not just an
  incidental side effect of using structured outputs. A response that somehow doesn't match (malformed JSON,
  wrong enum value, missing field) degrades to `aiAnalysis.status: "FAILED"`, never gets partially/incorrectly
  written.
- **No API key ever reaches the frontend.** `getAnthropicClient()`/`ANTHROPIC_API_KEY` are only imported by
  server-side files (`server/utils/`, `server/services/`) — no `NEXT_PUBLIC_` prefix, no client component ever
  imports `@anthropic-ai/sdk` or `server/config/env.js`. The frontend only ever sees the already-classified
  `aiAnalysis` object back from `/api/v1/complaints/*`.
- **Classification runs synchronously inside `createComplaint`**, not via a queue/webhook — same tradeoff already
  made for Cloudinary uploads and Razorpay calls elsewhere in this codebase (no background-job infrastructure
  exists yet). `classifyComplaint`'s own 15s request timeout keeps this bounded — a slow/hung AI call can't hang
  the complaint-creation request indefinitely, it just times out into `FAILED` like any other failure mode.
- **Model defaults to `claude-opus-5`** (`env.ANTHROPIC_MODEL`, overridable per-environment) — this is a
  deliberate default per current Claude API guidance to default to the most capable model rather than
  pre-optimizing for cost on a new feature; a business that wants a cheaper/faster model for this specific,
  low-complexity classification task can override `ANTHROPIC_MODEL` (e.g. to a Haiku-tier model) without any
  code change. Thinking is left at its Claude Opus 5 default (adaptive, on) rather than explicitly disabled — the
  model docs flag two real failure modes when thinking is explicitly disabled on this model family (tool-call-as-
  plain-text, `<thinking>` tag leakage into output), neither of which is worth risking for a background
  classification call; `effort: "low"` keeps token spend/latency down without touching the `thinking` param.
- **Complaint→Order linking is optional and staff-picked, not free text.** `ComplaintFormModal` only shows an
  order dropdown after a customer is selected, populated from the existing `GET /customers/:id/orders` endpoint
  (Customer Management, reused as-is — no new endpoint) — mirrors `OrderFormModal`'s `CustomerPicker` pattern
  exactly, including deferring every `setState` call in the order-fetch effect into `.then()`/`.catch()` (never
  synchronously in the effect body) to satisfy this codebase's `react-hooks/set-state-in-effect` lint rule; the
  effect additionally does nothing at all (no fetch, no reset) when no customer is selected, since the order
  picker is simply hidden in that case — one fewer synchronous-setState call to worry about, not just a deferred
  one.

**Verified (2026-08-15):** ran a live dev server (`--webpack`, no `ANTHROPIC_API_KEY` set in this session's
environment) and drove the full flow with curl using a fresh test business: register → create customer → create
complaint (AI analysis correctly resolved to `UNAVAILABLE` with a friendly error message, complaint still fully
saved) → list (filter/pagination correct) → get detail → `PATCH .../status` (status + resolution notes both
applied) → `POST .../retry-analysis` (still `UNAVAILABLE`, as expected with no key — confirms the retry path
itself works end-to-end). Cross-tenant isolation confirmed: a second, unrelated business gets 404 (not 403) on
the first business's complaint. Validation confirmed: a sub-10-character description is rejected 400 with a
field-level message. Unauthenticated request confirmed 401. `/complaints` and `/complaints/[id]` (with a real
complaint) both confirmed to server-render (HTTP 200, no error-overlay markers) with a real session cookie —
same SSR-only verification level as every prior phase. `npm run lint` is clean; Prettier applied to every new/
changed file. **Not verified: the actual Claude API call succeeding end-to-end** — no `ANTHROPIC_API_KEY` was
available in this session's environment, so only the "AI unavailable" degradation path was exercised live; the
request shape (`output_config.format` with a JSON schema, `claude-opus-5`, adaptive thinking at `effort: "low"`)
follows current Claude API documentation exactly but has not been confirmed against a real API response. **Also
not verified: interactive browser testing** (no browser automation tool available this session, same limitation
as every prior phase) — the Log Complaint modal (customer search-select, order dropdown), the AI Analysis card's
three states (analyzed/failed/unavailable) and its Retry button, and the resolution-status form have not been
visually clicked through. Before this ships: get a real `ANTHROPIC_API_KEY`, log a complaint, and confirm the AI
Analysis card renders a real classification end-to-end.

## What's built so far — Invoice Management, complete

Business Owner/Manager get full visibility into generated invoices; Customers get read-only access to their own.
Generation is automatic (no manual "create invoice" flow exists), triggered off the order lifecycle rather than
built as a standalone CRUD feature.

```
src/server/constants/invoiceStatus.js                 # INVOICE_STATUS DRAFT/ISSUED/PAID/CANCELLED/REFUNDED
src/server/models/Invoice.model.js                     # pre-existing Phase-0 scaffold, reworked: +paymentId
                                                        #   (ref Payment), +deliveryFee, discountAmount renamed
                                                        #   from the scaffold's plain field, REFUNDED added to the
                                                        #   status enum, pdfUrl/dueAt dropped (unused, no due-date
                                                        #   or stored-PDF concept anywhere in this feature)
src/server/validation/invoice.validation.js            # zod: list query (business — search/status/paymentStatus/
                                                        #   date range), list-mine query (customer — status only)
src/server/services/invoice.service.js                 # generateInvoiceForOrder (idempotent, snapshots amounts
                                                        #   off the order), syncInvoiceStatusOnPayment (ISSUED ->
                                                        #   PAID -> REFUNDED, mirrors Payment.status), listInvoices/
                                                        #   getInvoice (business, tenant-scoped), listMyInvoices/
                                                        #   getMyInvoice (customer, scoped to the caller's own
                                                        #   Customer record only), renderInvoiceHtml (the download)
src/app/api/v1/invoices/route.js                        # GET — list (Owner/Manager)
src/app/api/v1/invoices/[id]/route.js                    # GET — detail (Owner/Manager)
src/app/api/v1/invoices/[id]/download/route.js           # GET — HTML document, Content-Disposition: attachment
src/app/api/v1/customers/me/invoices/route.js            # GET — list (Customer, own invoices only)
src/app/api/v1/customers/me/invoices/[id]/route.js        # GET — detail (Customer, own invoices only)
src/app/api/v1/customers/me/invoices/[id]/download/route.js  # GET — download (Customer, own invoices only)
src/lib/invoiceStatus.js                                # client-safe label/badge-variant lookup
src/components/dashboard/StatusBadge.jsx                 # +InvoiceStatusBadge
src/components/invoices/                                 # InvoicesPage (search/status/paymentStatus/date-range
                                                        #   filters, mirrors PaymentsPage), InvoiceTable (shared by
                                                        #   both audiences via a `showCustomer` prop), InvoiceDetail
                                                        #   (shared by both audiences via `apiBasePath`/`showCustomer`
                                                        #   props — one component, not two near-duplicates)
src/components/myInvoices/MyInvoicesPage.jsx              # Customer's own list (status filter only, no search —
                                                        #   nothing to search across when it's always just "mine")
src/app/(app)/invoices/page.js, [id]/page.js
src/app/(app)/my-invoices/page.js, [id]/page.js           # first Customer-role page in the app — no other feature
                                                        #   had built a CUSTOMER-facing UI route before this
src/components/layout/Sidebar.jsx                         # +Invoices (management roles), +My Invoices (+CUSTOMER_ROLES,
                                                        #   new — the first sidebar entry ever gated to CUSTOMER)
src/server/services/orderStateMachine.service.js          # changeOrderStatus: on toStatus === DELIVERED, calls
                                                        #   generateInvoiceForOrder after the transaction commits
                                                        #   (best-effort, logged-not-thrown — same posture as its
                                                        #   existing notifyOrderStatusChange call)
src/server/services/payment.service.js                    # verifyOnlinePayment, recordCodCollection, and the
                                                        #   webhook's payment.captured branch each call
                                                        #   syncInvoiceStatusOnPayment right after payment.save()
src/server/services/order.service.js                      # updateOrderPaymentStatus (the manual admin path,
                                                        #   including REFUNDED) also calls syncInvoiceStatusOnPayment
```

**Design decisions worth knowing before extending this:**

- **"Successfully completed" = `ORDER_STATUS.DELIVERED`.** That's the only order status this feature treats as
  invoice-worthy — `orderStateMachine.service.js`'s `changeOrderStatus` is still the only function that writes
  `Order.status` (architecture #8), so generation is hooked there rather than duplicated across every caller
  (the generic status endpoint, delivery-execution's OTP-verified completion flow, etc. all funnel through it).
- **Invoice amounts are snapshotted off the order at generation time**, not derived live — `subtotal`/
  `deliveryFee`/`discountAmount`/`totalAmount` are stored on `Invoice` itself (`totalAmount` reuses `order.
  totalAmount` directly rather than re-deriving subtotal+fee-discount, so it can never drift from the order's own
  math). Business info, customer info, and delivery address are **not** snapshotted — they're joined live from
  `Business`/`Customer`/`Order.deliveryAddress` at read time (same plain-tenant-scoped-query pattern `order.
  service.js`'s `getOrder` already uses), since nothing else in this codebase snapshots that data either and
  `Order.deliveryAddress` was already an immutable point-in-time copy before this feature existed. Payment
  method/status is also read live (never snapshotted) — deliberately, since "view payment status" means the
  *current* state, and that's exactly what changes after an invoice is issued but before it's paid.
- **No tax logic exists** — `taxAmount` defaults to `0` on every generated invoice; there's no configurable tax
  rate anywhere in the app. The field exists (model + detail view + download) so a future feature can populate it
  without a schema change, per this feature's own "tax if applicable" wording — AGENTS.md's "no region-specific
  tax compliance logic" instruction was read as covering exactly this: the field is supported, nothing computes it.
- **Duplicate prevention is structural, not just a runtime check**: `Invoice.orderId` carries a unique index, and
  `generateInvoiceForOrder` checks for an existing invoice before creating one *and* catches the duplicate-key
  error from a lost race as a safe no-op (returns the existing doc either way) — verified live under the redundant-
  transition case below. There is no manual "create invoice" endpoint anywhere for a client to even attempt one.
- **Invoice status auto-advances ISSUED -> PAID -> REFUNDED, matching `Payment.status`**, via
  `syncInvoiceStatusOnPayment` called from every place `Payment.status` can settle (online-verify, COD-collect,
  the Razorpay webhook, and the manual admin payment-status PATCH). It only ever moves *forward* along that path
  (never touches `DRAFT`/`CANCELLED`) and never throws — a payment settling must not fail because invoice
  bookkeeping hit a snag, same posture as this codebase's notification dispatch. `DRAFT` and `CANCELLED` are
  supported by the schema/enum (the task's explicit "support these 5 statuses" requirement) but have no code path
  that produces them today — there's no manual invoice-status-change endpoint, since the Business interface this
  task specified never asked for one (view/search/filter/detail/download/view-payment-status only). Revisit if a
  future task asks for manual void/cancel.
- **Download is a self-contained printable HTML document, not a PDF.** No PDF library exists in this app and one
  isn't justified by the architecture doc (`package.json` has no `pdfkit`/`puppeteer`/etc.) — `renderInvoiceHtml`
  returns inline-styled, asset-free HTML served with `Content-Disposition: attachment`, which a browser can open,
  print, or print-to-PDF. Every interpolated value is HTML-escaped (`escapeHtml`) even though the response is a
  download, not a rendered page — it still executes as a real HTML document if the user opens the saved file.
- **`InvoiceTable` and `InvoiceDetail` are shared components, not duplicated per-audience** — parametrized by
  `showCustomer` (hide the "Bill to"/customer column when a customer is viewing their own invoice — it would just
  echo their own name back) and, for the detail view, `apiBasePath`/`backHref`/`backLabel` (business hits
  `/invoices/:id`, customer hits `/customers/me/invoices/:id`). The download `<a>` tag is a plain same-origin
  anchor (`/api/v1{apiBasePath}/:id/download`), not routed through the axios instance — cookies ride along
  automatically since the whole app is same-origin, and a plain anchor is the only way to get the browser to honor
  `Content-Disposition: attachment` without extra blob-URL plumbing.
- **Customer identity is resolved server-side only** (`resolveOwnCustomer`: `Customer.findOne({businessId,
  linkedUserId: user._id})`), never accepted from the client — the `/customers/me/invoices*` routes take no
  customerId of any kind, request body or otherwise, so "do not trust customerId from the frontend" holds by
  construction, not by a runtime check. A customer whose portal account somehow has no linked `Customer` record
  gets 404, not a crash. This is the **first CUSTOMER-role UI surface anywhere in this app** — every previous
  feature's frontend was Business Owner/Manager or Delivery Executive only — so `Sidebar.jsx` gained its first
  `CUSTOMER_ROLES`-gated nav entry and `src/app/(app)/my-invoices/` is the first route group under `CUSTOMER`.

**Verified (2026-08-15):** a 56-assertion scripted smoke test (Node native `fetch`, per-session cookie jars, same
pattern as every prior phase) against the live dev server: full order lifecycle to `DELIVERED` auto-generated
exactly one invoice with correct amounts (`subtotal`/`deliveryFee`/`discountAmount`/`totalAmount` all verified
against the order's own numbers) and status `ISSUED`, with a correctly-formatted sequential `INV-00001`-style
number; business detail/download both correct (download returns `attachment` disposition and HTML containing the
invoice number); marking the order's payment `PAID` synced the invoice to `PAID`; the customer who placed the
order sees exactly their one invoice (list/detail/download all succeed); a **second, unrelated customer of the
same business** gets 404 on that invoice's detail (not just cross-tenant isolation — same-tenant, different-
customer isolation, this feature's specific hard requirement); a second business sees zero invoices and gets 404
on the first business's invoice id; unauthenticated requests get 401; a customer hitting `/invoices` (business-only)
and a business owner hitting `/customers/me/invoices` (customer-only) both get 403; re-attempting the `DELIVERED`
transition on an already-delivered order correctly 409s (`INVALID_STATUS_TRANSITION`) and confirmed no second
invoice was created. `/invoices`, `/invoices/:id`, `/my-invoices`, and `/my-invoices/:id` all confirmed to
server-render (HTTP 200, no Next.js error-overlay markers) with real session cookies for both roles — same SSR-
only verification level as every prior phase. `npm run lint` (both scoped to changed files and the full project)
is clean; Prettier applied to all new/changed files. **Not verified: interactive browser testing** (no browser
automation tool available this session, same limitation as every prior phase) — the filter controls, the
Download button's actual save-file behavior, the shared `InvoiceTable`/`InvoiceDetail` components' responsive
layout, and the downloaded HTML document's visual appearance when opened have not been visually clicked through.

## What's built so far — Delivery Attempt & Retry Management, complete

Covers the full failed-delivery lifecycle this task asked for: a Delivery Executive reporting a failed
delivery (reason/notes/photo evidence/location, only from OUT_FOR_DELIVERY or ARRIVED), a Business
Owner/Manager retrying it (schedule retry / reassign executive, unified into one action) or cancelling it, the
complete per-order attempt history, a business-dashboard widget, and real failure-reason analytics. Builds on
top of the `DELIVERY_ATTEMPTED` status and `DeliveryAttempt` model that already existed from Phase 0/Order
Management scaffolding but were never actually wired to a write path — `Order.service.js`'s `getOrder()` was
already reading `DeliveryAttempt` rows, just nothing had ever created one until this task.

```
src/server/constants/deliveryAttempt.js              NEW — DELIVERY_ATTEMPT_REASON (CUSTOMER_UNAVAILABLE/
                                                        WRONG_ADDRESS/CUSTOMER_REJECTED/PAYMENT_ISSUE/
                                                        DAMAGED_PACKAGE/CUSTOMER_REQUESTED_RESCHEDULE/OTHER,
                                                        replacing the Phase-0 scaffold's different placeholder
                                                        enum) + DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES (OTHER)
src/server/models/DeliveryAttempt.model.js            reworked reason enum; +locationAccuracyMeters,
                                                        +evidencePhotoStorageKey, +previousStatus (required) —
                                                        every field this task's "Record:" list asked for
src/server/models/Delivery.model.js                   +scheduledRetryAt (informational only, see below)
src/server/constants/orderStatus.js, src/lib/orderStatus.js   ORDER_STATUS_TRANSITIONS[DELIVERY_ATTEMPTED]
                                                        gained ASSIGNED (existing OUT_FOR_DELIVERY/CANCELLED
                                                        transitions kept, not removed)
src/server/services/orderStateMachine.service.js       changeOrderStatus now clears Delivery.scheduledRetryAt
                                                        whenever the order moves to OUT_FOR_DELIVERY, a fresh
                                                        DELIVERY_ATTEMPTED, or CANCELLED
src/server/services/storage.service.js                 LOCAL_KEY_PATTERN gained an "attempt" kind alongside
                                                        photo/signature, for evidence-photo storage keys
src/server/validation/deliveryExecution.validation.js  +reportDeliveryFailureSchema — notes mandatory only for
                                                        OTHER (DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES),
                                                        evidence photo + GPS all optional
src/server/services/deliveryExecution.service.js       +reportDeliveryFailure — ownership+status gated
                                                        (OUT_FOR_DELIVERY/ARRIVED only), writes the
                                                        DeliveryAttempt row before calling changeOrderStatus
                                                        (same "capture data, then flip status" order as
                                                        completeDelivery), so a failure partway through never
                                                        leaves a status change with no attempt record
src/server/validation/order.validation.js              +retryDeliverySchema
src/server/services/deliveryAssignment.service.js      +retryDelivery — unifies "schedule retry" and "reassign
                                                        delivery executive" into one function (deliveryStaffId
                                                        omitted = same executive, supplied = reassign), delegates
                                                        to changeOrderStatus's existing ASSIGNED branch
src/server/services/order.service.js                   getOrder()'s deliveryAttempts DTO now includes
                                                        previousStatus, deliveryExecutiveName (batch-resolved
                                                        per attempt, not just the order's current executive),
                                                        location, evidencePhotoUrl (signed); delivery DTO
                                                        +scheduledRetryAt
src/server/services/dashboard.service.js               +getFailedDeliveries (order/customer/executive/attempt
                                                        count/latest reason, via a $lookup to the latest
                                                        DeliveryAttempt per delivery), +retryRequired metric
                                                        (all DELIVERY_ATTEMPTED orders, not time-boxed to today)
src/server/services/analytics.service.js                +getFailureReasonStats — real DeliveryAttempt counts/
                                                        percentages per reason for the selected period
src/app/api/v1/delivery-executive/deliveries/[id]/report-failure/route.js   NEW — POST, DELIVERY_EXECUTIVE
src/app/api/v1/orders/[id]/retry/route.js                                   NEW — POST, BUSINESS_OWNER/MANAGER
src/lib/deliveryAttempt.js                             NEW — client-safe DELIVERY_ATTEMPT_REASON_LABELS/VALUES
src/components/myDeliveries/ReportFailureModal.jsx     NEW — reason select, conditionally-required notes,
                                                        reuses PhotoCapture/GpsCaptureButton from Proof of
                                                        Delivery for evidence
src/components/myDeliveries/DeliveryExecutionDetail.jsx  +"Report failed delivery" button (OUT_FOR_DELIVERY/
                                                        ARRIVED only) opening ReportFailureModal
src/components/orders/RetryDeliveryModal.jsx           NEW — executive picker (defaults to current, pick a
                                                        different one to reassign) + optional scheduled-for
                                                        datetime + note, same fresh-mount-per-open pattern as
                                                        AssignmentModal
src/components/orders/OrderDetail.jsx                  +"Retry delivery" button (DELIVERY_ATTEMPTED only); the
                                                        generic "Mark <status>" buttons no longer offer a bare
                                                        OUT_FOR_DELIVERY flip from DELIVERY_ATTEMPTED (Retry
                                                        delivery replaces it) but still offer Cancel; delivery-
                                                        attempts card now shows executive name, location (map
                                                        link), evidence-photo link, and a scheduled-retry banner
src/components/dashboard/FailedDeliveriesTable.jsx     NEW — the manager's retry backlog (order/customer/
                                                        executive/attempt count/latest reason/last attempt),
                                                        rows link to the order detail page where retry lives
src/components/dashboard/MetricsGrid.jsx               +"Retry required" tile
src/components/dashboard/BusinessDashboard.jsx         +Failed deliveries section
src/components/analytics/charts/FailureReasonChart.jsx  NEW — horizontal bar + table (dataviz skill's chart↔
                                                        table toggle), one consistent color (not per-status like
                                                        StatusDistributionChart, since every bar is the same
                                                        series here) ranked by count, direct-labeled counts +
                                                        percentages straight from getFailureReasonStats
src/components/analytics/AnalyticsPage.jsx             +FailureReasonChart
```

**Design decisions worth knowing before extending this:**

- **"Schedule retry" and "reassign delivery executive" are one action, not two.** Both are
  `DELIVERY_ATTEMPTED -> ASSIGNED` with a specific executive — the only difference is whether the picked
  executive is the current one or a different one. `retryDelivery` and `RetryDeliveryModal` both model this as
  a single flow (an executive picker defaulting to whoever's currently assigned, an optional reassignment,
  an optional schedule) rather than duplicating near-identical code paths — same consolidation reasoning
  `AssignmentModal` already uses for first-assign vs. reassign. "Cancel order" needed no new backend code at
  all: `DELIVERY_ATTEMPTED -> CANCELLED` was already a legal transition through the existing generic
  `/orders/:id/status` endpoint.
- **`scheduledRetryAt` is honestly scoped as informational only.** This app has no job scheduler (every
  "real-time" feature so far — live tracking, notifications — is polling or event-triggered, never a cron), so
  a "retry at 3pm" can't actually *do* anything automatically. It's recorded for the manager's/executive's own
  reference (shown as a banner on the order detail page) and cleared the moment it's superseded — a new failed
  attempt, an actual `OUT_FOR_DELIVERY` start, or cancellation — via a small addition to
  `changeOrderStatus` itself, not a separate write path. Nothing claims otherwise anywhere in the UI, same
  posture as Live Tracking's "don't claim real-time precision" design decision.
- **Notes are mandatory only for `OTHER`.** Every other reason is already specific enough to stand alone
  (`WRONG_ADDRESS`, `PAYMENT_ISSUE`, etc.); `OTHER` carries zero information by itself, so
  `DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES` (currently just `[OTHER]`) is the single source of truth for this,
  shared between the zod schema (server-authoritative) and the form (UX only). Verified live: `OTHER` with no
  notes is rejected 400; every other reason accepts an empty notes field.
- **The attempt record is written *before* the status transition, not after** — same ordering rationale
  `completeDelivery` already established (proof fields set before `changeOrderStatus` is called): if anything
  fails partway through, the worse outcome would be a status change with no record of why, not an orphaned
  attempt row with no status change. `changeOrderStatus` is still the only function that ever writes
  `Order.status` (architecture #8) — `reportDeliveryFailure` and `retryDelivery` both delegate to it rather
  than writing status themselves.
- **Evidence photos reuse the entire Proof of Delivery storage stack** (`storage.service.js`'s
  `uploadProofAsset`/`getSignedProofAssetUrl`, `decodeProofImage`, the same `PhotoCapture` component) with only
  a new `kind: "attempt"` folder segment — no new upload path, no new signed-URL scheme. Verified live: a real
  evidence-adjacent field (`location`) round-trips through the signed-URL-free GPS path, and the storage kind
  change was confirmed not to break the existing local-disk key-pattern guard.
- **Each attempt resolves its *own* delivery executive**, not the order's current one — `order.service.js`'s
  `getOrder()` now does a separate batch `DeliveryStaff` lookup keyed by each attempt's `deliveryStaffId`,
  since a reassignment between attempts means an earlier attempt's executive can differ from whoever's
  currently on the order. Verified live: after reassigning from Exec One to Exec Two and recording a second
  attempt, the order detail correctly shows "Exec One" on attempt 1 and "Exec Two" on attempt 2.
- **Dashboard's "Retry required" is a running backlog count, not a "today" tile** — every order currently
  sitting at `DELIVERY_ATTEMPTED` regardless of when it failed, distinct from the pre-existing "Failed
  deliveries today" tile (time-boxed, matches every other "today's" metric on that dashboard). Both are shown
  side by side rather than merged, since they answer different questions ("how many failed today" vs. "how
  many need action right now").
- **All analytics numbers come straight from real `DeliveryAttempt` documents** — `getFailureReasonStats`
  groups by `reason` within the same `[from, to]` window every other analytics metric uses (scoped by
  `attemptedAt`, the domain event time), computing percentages server-side. No fixture/fake data anywhere, per
  this task's explicit "Do not use fake analytics" requirement — confirmed empty-state renders correctly with
  zero attempts, and a single `CUSTOMER_UNAVAILABLE` attempt in an otherwise-empty period reports exactly
  100%.

**Verified (2026-08-15):** a 42-assertion scripted smoke test (Node native `fetch`, per-session cookie jars,
same pattern as every prior phase) against a live dev server covering: reporting a failure before
`OUT_FOR_DELIVERY` rejected (409), `OTHER` reason with no notes rejected (400), a valid failure report
(location + reason + notes) correctly transitions the order to `DELIVERY_ATTEMPTED` and sets
`attemptsCount: 1`, the executive can no longer act on the order afterward (409), the manager's order-detail
view shows the attempt with the correct executive name/previousStatus/location/reason, the dashboard's
`retryRequired` metric and `failedDeliveries` list both reflect it, analytics `failureReasonStats` reports
`CUSTOMER_UNAVAILABLE` at exactly 100%, retrying with a different executive + a `scheduledAt` transitions the
order back to `ASSIGNED` with the new executive and records `scheduledRetryAt`, the old executive is
immediately forbidden (403) while the new one can act, `scheduledRetryAt` is cleared the moment the new
executive actually starts the delivery, a second attempt (`OTHER` reason, with notes) correctly records
`attemptsCount: 2` and the right per-attempt executive, cancelling from `DELIVERY_ATTEMPTED` succeeds and
retrying a cancelled order is rejected (409 `ORDER_NOT_RETRYABLE`), and cross-tenant isolation holds (404, not
403, on both the retry endpoint and the order fetch). All 42 assertions passed. `npm run lint` and `prettier
--write` are clean over every changed file. `/`, `/orders`, `/orders/:id` (with a real `DELIVERY_ATTEMPTED`
order, attempt history, and evidence/location links all present), `/my-deliveries/:id` (with the new "Report
failed delivery" button), and `/analytics` (with the new failure-reason chart) were all confirmed to
server-render (HTTP 200, no error-overlay markers) with real session cookies — same SSR-only verification
level as every prior phase. **Not verified: interactive browser testing** (no browser automation tool
available this session, same limitation as every phase before it) — the reason dropdown, the photo-evidence
capture button, the GPS capture button, the retry modal's executive picker and datetime input, and the
failure-reason chart's hover/table-toggle have not been visually clicked through.

## What's built so far — Business Settings, complete

Business Owner-configurable profile, delivery policy, order policy, and per-Manager capability flags, covering
every field this task's spec listed across four sections (Business Profile / Delivery Settings / Order Settings /
Staff Permissions). Not a cosmetic settings-storage feature — every field is read by real enforcement code, not
just persisted and displayed.

```
src/server/constants/businessSettings.js             NEW — STAFF_PERMISSION keys (7), NOTIFICATION_PREFERENCE
                                                        keys (8), and DEFAULT_* objects for delivery/order
                                                        settings + staff permissions + notification prefs — every
                                                        default reproduces this app's pre-existing hardcoded
                                                        behavior exactly (otpRequired/photoRequired/
                                                        signatureRequired all true, "ORD"/5-digit numbering, all
                                                        notifications on, all Manager capabilities on), so
                                                        installing this feature changes nothing for a business
                                                        that never opens the settings page
src/server/models/Business.model.js                   +logoUrl, +website (plain URL fields, no upload — same
                                                        precedent as DeliveryStaff.profilePhotoUrl); +3 embedded
                                                        subdocument schemas: deliverySettings, orderSettings,
                                                        staffPermissions (customerNotificationPreferences nested
                                                        inside deliverySettings)
src/server/validation/business.validation.js          NEW — zod: updateBusinessProfileSchema (own address input
                                                        schema, deliberately separate from customer/order's —
                                                        this is the business's single reference location, not an
                                                        address book or an order snapshot), updateDeliverySettings
                                                        Schema (superRefine: rejects disabling both COD and online
                                                        payment at once), updateOrderSettingsSchema,
                                                        updateStaffPermissionsSchema (built from
                                                        STAFF_PERMISSION_VALUES so an unrecognized key is rejected
                                                        rather than silently ignored)
src/server/services/business.service.js               +getBusinessSettings/updateBusinessProfile/
                                                        updateDeliverySettings/updateOrderSettings/
                                                        updateStaffPermissions (all resolve the caller's OWN
                                                        business only, via getTenantId — never a client-supplied
                                                        id); +assertStaffPermission (Owner/Super Admin always
                                                        pass without a DB read; Manager checked against
                                                        Business.staffPermissions); +getBusinessConfig(tenantId) —
                                                        the internal, unsanitized lookup every enforcement point
                                                        below calls
src/server/middleware/withPermission.js               NEW — withPermission(permissionKey), a drop-in replacement
                                                        for withRole(OWNER, MANAGER) wherever the action is a
                                                        toggleable capability; composes withRole + assertStaffPermission
src/app/api/v1/businesses/me/settings/route.js         NEW — GET, Owner + Manager (combined read of all 4 sections)
src/app/api/v1/businesses/me/profile/route.js          NEW — PATCH, Owner-only
src/app/api/v1/businesses/me/delivery-settings/route.js  NEW — PATCH, Owner-only
src/app/api/v1/businesses/me/order-settings/route.js     NEW — PATCH, Owner-only
src/app/api/v1/businesses/me/staff-permissions/route.js  NEW — PATCH, Owner-only
src/server/validation/order.validation.js              createOrderSchema's deliveryFee lost its `.default(0)` —
                                                        omitted now means "use the business's configured default,"
                                                        not "explicitly free" (superRefine's discount-cap check
                                                        updated to treat omitted deliveryFee as 0 for that check
                                                        only, since real enforcement happens server-side anyway)
src/server/services/order.service.js                   createOrder now: rejects a paymentMethod the business has
                                                        disabled (codEnabled/onlinePaymentEnabled), resolves an
                                                        omitted deliveryFee to the business's configured default,
                                                        rejects delivery addresses beyond maxDeliveryDistanceKm
                                                        (haversine, only when the business address AND the
                                                        delivery address both have coordinates — "if supported"),
                                                        rejects totals below minOrderAmount; nextOrderNumber now
                                                        takes {prefix, padding} from Order Settings instead of a
                                                        hardcoded "ORD"/5
src/server/services/orderStateMachine.service.js       changeOrderStatus: new assertCancellationAllowed check
                                                        (cancellationWindowMinutes, disallowCancellationAfterDispatch)
                                                        runs right after assertValidTransition whenever toStatus
                                                        is CANCELLED — the single gate every cancellation (generic
                                                        status endpoint and the Delivery Attempt & Retry flow's
                                                        cancel action alike) now passes through
src/server/services/deliveryAssignment.service.js      retryDelivery now rejects once Delivery.attemptsCount
                                                        reaches orderSettings.maxRetryAttempts (409
                                                        RETRY_LIMIT_EXCEEDED) — the order isn't stuck, it can
                                                        still be cancelled, just not retried further
src/server/services/deliveryExecution.service.js       +autoVerifyOtp (Business Settings "Required delivery OTP"
                                                        off: markArrived auto-transitions ARRIVED -> OTP_VERIFIED
                                                        immediately instead of issuing/waiting for a code, reusing
                                                        the exact same legal transition edge — no change to
                                                        ORDER_STATUS_TRANSITIONS); completeDelivery's missing-proof
                                                        check now only requires photo/signature when
                                                        deliverySettings.photoRequired/signatureRequired are true
                                                        (GPS has no matching toggle in this feature's scope and
                                                        stays mandatory; OTP verification is always satisfied by
                                                        this point regardless of otpRequired, so still checked
                                                        unconditionally)
src/server/services/notification.service.js            +isCustomerNotificationEnabled + CUSTOMER_NOTIFICATION_
                                                        PREFERENCE_KEY map — gates only the *customer* recipient
                                                        in notifyOrderCreated/notifyOrderStatusChange/
                                                        notifyPaymentReceived/notifyPaymentFailed against Business
                                                        Settings' customerNotificationPreferences; manager
                                                        recipients and the OTP-delivery notification are never
                                                        gated (OTP isn't a "preference," it's how the customer
                                                        completes the delivery)
16 route files                                         retrofitted from withRole(OWNER, MANAGER) to
                                                        withPermission(<key>) on their mutating verb only (GETs
                                                        untouched): customers (POST, PATCH, status PATCH) ->
                                                        MANAGE_CUSTOMERS; delivery-staff (POST, PATCH, status
                                                        PATCH, availability PATCH) -> MANAGE_DELIVERY_STAFF;
                                                        orders (POST, status POST) -> MANAGE_ORDERS; orders
                                                        payment PATCH -> MANAGE_PAYMENTS; orders assign/retry
                                                        POST -> ASSIGN_DELIVERIES; complaints (POST, status
                                                        PATCH, retry-analysis POST) -> MANAGE_COMPLAINTS;
                                                        analytics GET -> VIEW_ANALYTICS
src/lib/businessTypes.js                               +BUSINESS_TYPE_LABELS (extracted from the register page,
                                                        which now imports it — same labels, one source, reused by
                                                        Business Settings' Profile tab)
src/lib/businessSettings.js                            NEW — client-safe STAFF_PERMISSION_FIELDS/
                                                        NOTIFICATION_PREFERENCE_FIELDS (key+label+description),
                                                        hand-kept in sync with the server constants (src/server/
                                                        is never imported client-side)
src/components/ui/Switch.jsx, Select.jsx               NEW shared UI — Switch (labeled boolean toggle, the first
                                                        feature in this codebase with enough boolean fields to
                                                        justify one) and Select (labeled <select>, mirrors Input's
                                                        label/error/helperText shape)
src/components/settings/                                SettingsPage (tab container: fetches GET .../settings
                                                        once, renders one of 4 forms per tab, each form
                                                        conditionally unmounted on tab switch so remounting from
                                                        the latest saved props is the reset mechanism — same
                                                        fresh-mount pattern CustomerFormModal established, no
                                                        reset effect needed), BusinessProfileForm,
                                                        DeliverySettingsForm, OrderSettingsForm,
                                                        StaffPermissionsForm — every form wraps its fields in a
                                                        native <fieldset disabled={!canEdit}>, which (per the
                                                        HTML spec) disables every control inside including the
                                                        Switch's <button>, without threading `disabled` through
                                                        each field by hand
src/app/(app)/settings/page.js                          NEW
src/components/layout/Sidebar.jsx                       Settings nav link enabled (was a disabled "Soon"
                                                        placeholder since Phase 1), gated to
                                                        BUSINESS_OWNER/BUSINESS_MANAGER
```

**Design decisions worth knowing before extending this:**

- **Settings are embedded subdocuments on `Business`, not a separate collection.** They're inherently 1:1 with
  the tenant root and there's exactly one owner of the write path (Business Owner) — a separate
  `BusinessSettings` collection would only add a join for no isolation benefit, and `Business` already isn't
  tenant-scoped (`tenantScope` plugin) since it *is* the tenant root, so nesting doesn't complicate that.
- **GET is Owner + Manager; every PATCH is Owner-only**, enforced at the route level (`withRole(ROLES.
  BUSINESS_OWNER)` with no Manager in the allowed-roles list at all — not a runtime permission check that could
  be misconfigured to `true`). This satisfies the task's "do not allow a Manager to modify Owner-level settings"
  requirement structurally: a Manager calling any of the four PATCH endpoints is rejected by the role gate
  before any Business Settings-specific logic ever runs. Staff Permissions (the fourth section) is itself
  subject to this same Owner-only gate — a Manager can never grant themselves or another Manager a capability.
- **Staff Permissions is a separate, additive concept from role-based access** — it only ever narrows what a
  `BUSINESS_MANAGER` can do (toggle off one of 7 capabilities); it can never grant a Manager something a
  `BUSINESS_OWNER`-only route already forbids (Business Settings' own PATCH endpoints included), and it never
  affects `BUSINESS_OWNER`, `DELIVERY_EXECUTIVE`, `CUSTOMER`, or `SUPER_ADMIN` at all —
  `assertStaffPermission` no-ops immediately for any non-Manager role, so an Owner's request never pays even the
  extra DB lookup. **Not every Manager-accessible action in this app was retrofitted** — only the write actions
  that map cleanly onto one of the 7 capability keys (see the route-retrofit list above). Every GET/list/detail
  endpoint stays ungated (viewing isn't a "capability" in this feature's scope), and Invoices (no mutation
  endpoint exists at all — auto-generated only) needed no retrofit.
- **Every numeric "unlimited/no-limit" setting is modeled as `null`, not `0` or `-1`** —
  `maxDeliveryDistanceKm`, `cancellationWindowMinutes`, and `maxRetryAttempts` all use `null` for "not
  enforced," consistent with this codebase's existing `Delivery.scheduledRetryAt`-style optional-field
  conventions. `cancellationWindowMinutes: 0` is meaningfully different from `null` — it means "cancellable for
  effectively zero minutes" (i.e., blocked almost immediately), not "unlimited" — confirmed live in the smoke
  test below.
- **"Required delivery OTP" off doesn't add a second path through the order-status graph.** `ORDER_STATUS_
  TRANSITIONS[ARRIVED]` already legally allows `OTP_VERIFIED` (the real verification flow's own edge) — when
  `otpRequired` is false, `markArrived` just drives that same transition itself (`autoVerifyOtp` sets `proof.
  otp.verifiedAt` the same way real verification does, then calls `changeOrderStatus` immediately) instead of
  issuing a code and waiting for `verifyDeliveryOtp` to be called separately. No change to `orderStatus.js`'s
  transition graph at all. If OTP is later required again mid-delivery (Owner flips the toggle between two
  orders), each order's flow is independent — the setting is read fresh on every `markArrived` call, not cached
  at order-creation time.
- **`maxDeliveryDistanceKm` is genuinely conditional on "if supported"**, per the task's own wording: it's a
  no-op unless *both* the business's address (Profile tab) and the specific order's delivery address have
  captured coordinates — a business that never sets its own lat/long, or an order whose address has no
  coordinates, simply skips the check rather than erroring. Reuses `geo.js`'s existing `haversineDistanceMeters`
  (already used for GPS-vs-delivery-address plausibility checks in Proof of Delivery) rather than a new distance
  function.
- **Order numbering format changes are forward-only, not retroactive** — `orderNumberPrefix`/`orderNumberPadding`
  are read fresh by `nextOrderNumber` on every order creation; changing them mid-stream doesn't renumber
  existing orders (the per-business `Counter.value` sequence itself is untouched by a prefix/padding change, so
  a business that goes `ORD-00001` → (changes prefix) → `BIZ-00002` never collides with itself).
- **Customer notification preferences gate only the customer recipient**, never the Business Owner/Manager
  recipients on the same event — a business turning off "payment failed" notifications for customers still
  wants its own staff to see them. `sendOtpNotification` (the OTP-delivery path) is entirely unaffected by this
  feature; it was already a separate, pre-existing code path with no `NOTIFICATION_TYPE` preference mapping, and
  deliberately stays that way (see `notification.service.js`'s `CUSTOMER_NOTIFICATION_PREFERENCE_KEY` comment).
- **No secret credentials exist on `Business` to accidentally expose** — Razorpay/Cloudinary/Anthropic
  credentials all live in `env.js` (server-only process env), never on the `Business` document, so "do not
  expose secret credentials in business settings" held by construction; nothing needed to be redacted from
  `sanitizeProfile`/`sanitizeDeliverySettings`/etc.
- **No Business Manager creation UI/API exists anywhere in this app** (only `registerBusinessOwner`,
  `createDeliveryExecutive`, and `registerCustomer` create users) — verifying Staff Permissions required
  inserting a `BUSINESS_MANAGER` `User` document directly via the MongoDB driver in the smoke test below, not
  through any API. Flagged as a real gap: there's no way for an Owner to actually create a Manager account today,
  in the UI or the API — likely the next feature this app needs, since Staff Permissions is now meaningless
  without one.

**Verified (2026-08-15):** a 67-assertion scripted smoke test (Node native `fetch`, per-session cookie jars —
one bug caught and fixed during scripting itself: calling `POST /auth/register-customer` on the *Owner's* cookie
jar silently overwrote the Owner's session cookies with the new customer's, exactly like a real browser would;
fixed by using a throwaway session for that one call) against the live dev server covered: every default value
matches `DEFAULT_*` exactly on a fresh business; Manager can `GET` settings but gets 403 on all four `PATCH`
endpoints; Owner `PATCH` succeeds on all four and persists (profile name/logo/website/phone/email/address with
lat-long all round-tripped); disabling both `codEnabled` and `onlinePaymentEnabled` together is rejected 400;
order creation rejects a disabled payment method (COD) with `codEnabled: false`; rejects a total below
`minOrderAmount`; rejects a delivery address beyond `maxDeliveryDistanceKm` from the business's own address
(haversine); a valid order uses the configured default `deliveryFee` (order didn't specify one) and the
configured `orderNumberPrefix`/`orderNumberPadding` (`BIZ-0001` format, prefix auto-uppercased by the schema);
a portal-linked customer does **not** get an `ORDER_CREATED` notification while that preference is off, and
**does** once re-enabled; toggling `manageCustomers` off blocks a Manager's `POST /customers` (403) and
re-enabling it unblocks the identical request (201); a full delivery lifecycle with `otpRequired`/
`photoRequired`/`signatureRequired` all off completes end-to-end (`ASSIGNED → OUT_FOR_DELIVERY →` auto-jump to
`OTP_VERIFIED` on "mark arrived," GPS captured, `DELIVERED`) with `photoUrl`/`signatureUrl` both correctly
`null` in the response, no photo/signature ever captured; a 0-minute cancellation window blocks cancellation
(409 `ORDER_NOT_CANCELLABLE`); `disallowCancellationAfterDispatch` blocks cancelling an `OUT_FOR_DELIVERY` order
(409) while a still-`PENDING` order cancels normally once both rules are relaxed; `maxRetryAttempts: 1` blocks
retrying a delivery after its first recorded failed attempt (409 `RETRY_LIMIT_EXCEEDED`). All 67 assertions
passed. `npm run lint` is clean; Prettier applied to every new/changed file. `/settings` and `/register`
confirmed to server-render (HTTP 200, no error-overlay markers, "Settings"/"DeliverFlow" nav text and the
expected `RequireAuth` "Checking your session…" SSR fallback present) with a real session cookie — same
SSR-only verification level as every prior phase. **Not verified: interactive browser testing** (no browser
automation tool available this session, same limitation as every phase before it) — the tab switching, the
Switch toggles' visual state, the disabled/read-only `<fieldset>` appearance for a Manager, and responsive
breakpoints have not been visually clicked through.

## What's built so far — Super Admin Platform, complete

Super Admin only. Covers the platform-operator surface this task asked for: a cross-tenant dashboard, business
activate/suspend, platform user view/search/disable, and platform health — deliberately kept read-only wherever
"operational data" would otherwise be at risk, per this task's own "do not allow Super Admin actions to
accidentally modify business operational data" instruction. Also fixes a real, previously-latent gap this task
exposed: `SUPER_ADMIN` was a defined role (`ROLES.SUPER_ADMIN`, `User.model.js`'s businessId exception,
`getTenantId`'s null case) with no way to create one, no dashboard, and no page that wouldn't have 500'd if a
Super Admin had ever actually logged in (see the Notification gating note below) — this is the first task to make
the role real end-to-end.

```
src/server/constants/superAdmin.js                    NEW — BUSINESS_ACCOUNT_STATUS (ACTIVE/SUSPENDED),
                                                        PLATFORM_USER_STATUS (ACTIVE/DISABLED),
                                                        SUPER_ADMIN_AUDIT_ACTION (BUSINESS_ACTIVATED/
                                                        BUSINESS_SUSPENDED/USER_ENABLED/USER_DISABLED),
                                                        SUPER_ADMIN_AUDIT_TARGET_TYPE (BUSINESS/USER) — all
                                                        just vocabulary over the existing Business.isActive/
                                                        User.isActive fields, no new booleans added to either model
src/server/models/SuperAdminAuditLog.model.js          NEW — actorUserId+actorName (snapshotted), action,
                                                        targetType/targetId/targetLabel (snapshotted), reason,
                                                        createdAt. Platform-level, deliberately outside tenancy —
                                                        no businessId, no tenantScope plugin (same exception
                                                        User.model.js already carries for Super Admin rows)
src/server/models/ErrorLog.model.js                    NEW — message/stack/method/path/statusCode, 30-day TTL
                                                        index. Backs Platform Health's "Recent errors"; only
                                                        handleApiError's genuinely-unexpected-error branch writes
                                                        to it, never routine 4xx AppErrors
src/server/models/index.js                             +SuperAdminAuditLog, +ErrorLog exports
src/server/validation/superAdmin.validation.js         NEW — zod: list-businesses/list-users query schemas,
                                                        set-business-status/set-user-status (superRefine: reason
                                                        required only for the "negative" transition — suspend/
                                                        disable, not activate/enable), list-audit-log query
src/server/services/superAdminAudit.service.js         NEW — recordSuperAdminAction (awaited, not fire-and-
                                                        forget — a lost audit entry is this feature's actual
                                                        failure mode, unlike best-effort notification dispatch
                                                        elsewhere), listSuperAdminAuditLog
src/server/services/platformAdmin.service.js           NEW — getPlatformDashboard (cross-tenant totals),
                                                        listBusinessesForAdmin/getBusinessDetailForAdmin (read-
                                                        only profile + real stats), setBusinessActiveStatus (the
                                                        ONLY Super Admin write path onto Business, and it only
                                                        ever touches `isActive`), listPlatformUsers/
                                                        getPlatformUserDetail, setPlatformUserStatus (blocks
                                                        targeting a SUPER_ADMIN or the actor's own account),
                                                        getPlatformHealth
src/server/errors/handleApiError.js                    +logUnexpectedError — persists to ErrorLog on the
                                                        INTERNAL_ERROR branch only, awaited but wrapped so a
                                                        logging failure (e.g. DB itself is down) can never mask
                                                        the real error response
src/server/utils/asyncHandler.js                       handleApiError now also receives `request` (for
                                                        method/path on the logged error)
src/server/middleware/authenticate.js                  +suspended-business check: any authenticated request for
                                                        a user whose business is now `isActive: false` gets 401
                                                        immediately, same "flip a flag, re-check every request"
                                                        posture as the isActive check right above it
src/server/services/auth.service.js                    login() now rejects a suspended business's users with a
                                                        clear message instead of letting them log in and then
                                                        immediately 401 on their next request
src/app/api/v1/super-admin/dashboard/route.js                    NEW — GET
src/app/api/v1/super-admin/businesses/route.js                   NEW — GET (list)
src/app/api/v1/super-admin/businesses/[id]/route.js               NEW — GET (detail)
src/app/api/v1/super-admin/businesses/[id]/status/route.js        NEW — PATCH (activate/suspend)
src/app/api/v1/super-admin/users/route.js                         NEW — GET (list)
src/app/api/v1/super-admin/users/[id]/route.js                    NEW — GET (detail)
src/app/api/v1/super-admin/users/[id]/status/route.js             NEW — PATCH (disable/enable)
src/app/api/v1/super-admin/health/route.js                        NEW — GET
src/app/api/v1/super-admin/audit-log/route.js                     NEW — GET
scripts/create-super-admin.js                          NEW — one-time CLI bootstrap for the first SUPER_ADMIN
                                                        account, talks to MongoDB directly (see design notes)
package.json                                            +"create-super-admin" script
src/lib/superAdmin.js                                   NEW — client-safe status/role/audit-action label +
                                                        badge-variant lookups
src/components/superAdmin/                              NEW — SuperAdminDashboard (+PlatformMetricsGrid),
                                                        BusinessesPage/BusinessTable/BusinessStatusBadge/
                                                        BusinessDetail, UsersPage/UserTable/
                                                        PlatformUserStatusBadge/UserDetail, PlatformHealthPage,
                                                        SuperAdminListSkeleton
src/app/(app)/page.js                                   +SUPER_ADMIN branch (renders SuperAdminDashboard at `/`,
                                                        same per-role dispatch pattern as BusinessDashboard/
                                                        DeliveryExecutiveDashboard)
src/app/(app)/super-admin/businesses/page.js, [id]/page.js       NEW
src/app/(app)/super-admin/users/page.js, [id]/page.js             NEW
src/app/(app)/super-admin/health/page.js                          NEW
src/components/layout/Sidebar.jsx                       +Businesses/Platform users/Platform health nav links
                                                        (SUPER_ADMIN-only); Notifications nav link now excludes
                                                        SUPER_ADMIN (see design notes)
src/components/layout/Topbar.jsx                        NotificationBell now skipped for SUPER_ADMIN (same reason)
src/proxy.js                                            +edge-level role redirect: an authenticated non-Super-
                                                        Admin hitting `/super-admin/*` is redirected to `/` before
                                                        the page shell even renders (getSessionRole reads the
                                                        JWT's existing `role` claim — no new DB/model import,
                                                        proxy.js stays DB-free per its existing comment)
```

**Design decisions worth knowing before extending this:**

- **Business Owner/Manager/Delivery Executive/Customer access is enforced by suspension, not just displayed.**
  Before this task, `Business.isActive` existed on the schema but nothing ever read it outside registration's
  `Business.findOne({slug, isActive:true})` — a "suspended" business's users could still log in and act freely.
  `authenticateRequest` now 401s any request once `Business.isActive` is false (same enforcement shape as the
  `User.isActive` check immediately above it, and as Delivery Staff status/Business Settings elsewhere in this
  app), and `login()` rejects with a clear message rather than letting the user in and immediately bouncing them.
  Verified live: an already-issued access token 401s on its very next request the moment the business is
  suspended, and a fresh login attempt is rejected with "This business account has been suspended."
- **`setBusinessActiveStatus` is the only Super Admin write path onto a `Business` document, and it only ever
  touches `isActive`.** No Super Admin route can edit a business's name, settings, or any operational data —
  this is what makes "do not allow Super Admin actions to accidentally modify business operational data" true by
  construction, not convention. `getBusinessDetailForAdmin`'s profile fields (name/slug/type/contact/address) are
  read-only, and its `stats` block (owner/manager/executive/customer counts, order counts, revenue collected) is
  computed fresh on every request, never stored or editable.
- **Platform-wide totals bypass the tenantScope guard on purpose, and only there.** `Order`/`Delivery`/`Payment`
  carry the `tenantScope` plugin (architecture decision #7's "layer 3 backstop"), which throws on any query
  without a `businessId` filter — exactly the right behavior for tenant-scoped service code, and exactly wrong
  for `getPlatformDashboard`'s legitimate cross-tenant totals. `Model.collection` (the raw MongoDB driver
  Collection Mongoose wraps internally) reaches around Mongoose's query middleware entirely, bypassing the guard
  deliberately — used only in `getPlatformDashboard`, nowhere else in this codebase. Every *other* query in
  `platformAdmin.service.js` (per-business stats, business/user list filters) supplies a real `businessId` and
  passes the guard the normal way.
- **A reason is required only for the "negative" transition** (suspend, disable) — `setBusinessStatusSchema`/
  `setPlatformUserStatusSchema`'s `superRefine` enforces this server-side, not just as a UI nicety. Restoring
  access (activate/enable) leaves reason optional, since "why" is usually just "this was resolved." Verified
  live: suspending/disabling with no reason is rejected 400; the recorded audit entry carries the given reason
  verbatim.
- **Audit logging is awaited, not fire-and-forget**, unlike this codebase's usual "never block/throw on an
  optional side effect" posture (notification dispatch, invoice sync). A dropped audit entry is the specific
  failure this feature exists to prevent, so `recordSuperAdminAction` is a normal awaited call inside
  `setBusinessActiveStatus`/`setPlatformUserStatus` — if it fails, the mutation still already happened (no
  cross-collection transaction spans both), but the error surfaces as a real 500 instead of being silently
  swallowed.
- **A Super Admin account can never be targeted by the User Management "disable" action, and an actor can never
  target their own account** — both checked in `setPlatformUserStatus` before anything else runs. Verified live:
  targeting a Super Admin (including the caller's own id) returns 403 `"Super Admin accounts cannot be managed
  from here"` before the self-check would even get a chance to fire.
- **There is deliberately no HTTP registration path for `SUPER_ADMIN`** — `registerBusinessOwner`/
  `registerCustomer` remain the only self-service signup flows. `scripts/create-super-admin.js` talks to MongoDB
  directly (native `mongoose.connect`, a hand-declared minimal `User` schema — not imported from
  `src/server/models/User.model.js`, since that file's `@/*` path alias doesn't resolve outside Next.js's
  bundler) and is meant to be run once per environment by whoever has operational DB access, the same
  `createsuperuser`-style posture as Django. Reads `MONGODB_URI` from the process environment or `.env.local`
  (a tiny inline parser — no new `dotenv` dependency). Verified live: created a real Super Admin, logged in with
  it, and confirmed a duplicate-email re-run is rejected before touching the DB.
- **Fixed a real pre-existing gap this task exposed**: `NotificationBell` (mounted in `Topbar` for every
  authenticated user) and the Notifications page both call notification endpoints that resolve `businessId` via
  `getTenantId(user)` — `null` for Super Admin, which the tenantScope guard on `Notification` refuses outright
  (500). No Super Admin had ever actually used this app's UI before this task, so the bug was latent. Fixed by
  excluding `SUPER_ADMIN` from both `NotificationBell`'s render and the Sidebar's Notifications nav entry — Super
  Admin has no per-business notifications by design; the platform audit log is its equivalent activity feed. Not
  fixed at the notification-service layer, since Super Admin genuinely has nothing to be notified about there.
- **Three independent layers gate every `/super-admin/*` page**, matching this task's explicit "must never
  access Super Admin functionality by manually entering URLs" requirement: `proxy.js`'s edge redirect (decodes
  the JWT's own `role` claim, no DB hit — optimistic, same as its existing auth check), `RequireAuth`'s
  client-side `roles` prop (present in the component since Customer Management but never actually used until
  this task — this is its first real caller), and every `/api/v1/super-admin/*` route's `withRole(ROLES.
  SUPER_ADMIN)` gate (authoritative; the only one that can't be bypassed by a crafted request). Verified live:
  an authenticated Business Owner hitting a `/super-admin/*` page gets edge-redirected to `/`; hitting the API
  directly gets 403; an unauthenticated request gets 401/redirected to `/login`.
- **"Platform revenue" is the sum of every business's own collected payments, not a DeliverFlow subscription
  fee** — this app has no billing model for tenant businesses (Business Settings has no plan/tier concept), so
  the dashboard says so explicitly in a caption rather than let the label imply monetization that doesn't exist.

**Verified (2026-08-16):** live end-to-end against a real dev server (`localhost:3001` — Next.js detected an
already-running dev server and refused to start a second one; used the existing one rather than killing it) using
`scripts/create-super-admin.js` to create a real Super Admin and a freshly-registered test business: platform
dashboard totals correct against the live dev DB; business list/search/detail correct; suspend-without-reason
rejected 400, suspend-with-reason succeeded and immediately 401'd the owner's live session *and* rejected a fresh
login attempt with a clear message; reactivation restored both; audit log recorded both actions with the actor
name, reason, and correct target; platform user list/search/detail correct; disable-without-reason rejected 400,
disable-with-reason succeeded and immediately 401'd the owner's session; disabling a Super Admin (including the
actor's own account) rejected 403; re-enabling restored access; platform health returned `api: ok`, `database:
connected`, real uptime, and an empty (correct) recent-errors list. Role-gating verified at all three layers: a
Business Owner's session got edge-redirected away from a `/super-admin/*` page and 403'd calling the API directly;
an anonymous request got redirected to `/login` (both for `/` and for a `/super-admin/*` path); an authenticated
Super Admin loaded `/super-admin/businesses` with a plain 200, no redirect. `npm run lint` is clean; Prettier
applied to every new/changed file. **Not verified: interactive browser testing** (no browser automation tool
available this session, same limitation as every prior phase) — the dashboard's quick-link cards, the
suspend/disable confirmation modals' reason textarea, the businesses/users tables' filters, and the platform
health page's status cards have not been visually clicked through.

## What's built so far — Audit Logging System, complete

A single, unified, platform-wide audit trail covering the security- and business-sensitive actions listed in
this task's spec (login/failed login/logout, business created/suspended/activated, user created/enabled/
disabled, customer created/updated, delivery staff created, delivery assigned/reassigned, order created/
cancelled/status changed, payment status changed, COD collected, delivery attempt created, proof of delivery
submitted, invoice generated, business settings changed, and every Super Admin action) — wired into every
existing service that already performs one of these actions, not a bolt-on parallel system. Supersedes the
narrower `SuperAdminAuditLog` from the Super Admin Platform section above (which only covered 4 actions and had
no UI — a documented gap that session left behind); that model, its service, and its dead constants were
removed, not kept alongside the new one.

```
src/server/constants/auditLog.js                    NEW — AUDIT_ACTION (23 actions), AUDIT_ENTITY_TYPE (11
                                                        entities), AUDIT_SYSTEM_ACTOR_ROLE/
                                                        AUDIT_ANONYMOUS_ACTOR_ROLE (sentinels for webhook-
                                                        triggered and failed-pre-auth entries, alongside the
                                                        normal ROLE_VALUES)
src/server/models/AuditLog.model.js                  NEW — businessId (nullable), actorUserId+actorName+
                                                        actorRole (snapshotted), action, entityType, entityId+
                                                        entityLabel (snapshotted), previousState/newState/
                                                        metadata (Mixed), ipAddress, userAgent, createdAt-only
                                                        timestamps. NOT tenantScope-plugged (businessId is
                                                        legitimately null for some entries, and Super Admin's
                                                        platform-wide query has no single businessId to filter
                                                        by — same exemption User.model.js carries). A second,
                                                        DB-level immutability backstop beyond "no route exposes
                                                        a write": every update/delete query op and any
                                                        non-`isNew` save() throws
src/server/utils/requestMeta.js                      NEW — getRequestMeta(request): IP (x-forwarded-for/
                                                        x-real-ip) + User-Agent, the first place either is read
                                                        anywhere in this codebase
src/server/services/auditLog.service.js              NEW — recordAuditEvent (awaited, not fire-and-forget,
                                                        same "a lost entry is the failure this exists to
                                                        prevent" posture as the superseded
                                                        recordSuperAdminAction; accepts an optional `session` to
                                                        write atomically inside an existing transaction),
                                                        anonymousActor(), listAuditLogs (tenant-scoped),
                                                        listPlatformAuditLogs (Super Admin, optional businessId
                                                        drill-down filter)
src/server/validation/auditLog.validation.js         NEW — zod: listAuditLogsQuerySchema/
                                                        listPlatformAuditLogsQuerySchema (page/limit/search/
                                                        action/entityType/dateFrom/dateTo, +businessId for the
                                                        platform variant)
src/server/constants/businessSettings.js             +STAFF_PERMISSION.VIEW_AUDIT_LOG ("viewAuditLog", default
                                                        true — same additive, behavior-preserving pattern every
                                                        prior STAFF_PERMISSION key used)
src/server/models/Business.model.js                  +staffPermissionsSchema.viewAuditLog
src/server/services/business.service.js              sanitizeStaffPermissions +viewAuditLog
src/lib/businessSettings.js                          +STAFF_PERMISSION_FIELDS viewAuditLog entry (renders
                                                        automatically in StaffPermissionsForm — that component
                                                        is fully data-driven off this array, no component change
                                                        needed)
src/app/api/v1/audit-logs/route.js                   NEW — GET, withPermission(VIEW_AUDIT_LOG), always scoped
                                                        to the caller's own tenant server-side
src/app/api/v1/super-admin/audit-log/route.js        REWRITTEN — GET, withRole(SUPER_ADMIN), now calls
                                                        listPlatformAuditLogs instead of the removed
                                                        listSuperAdminAuditLog
src/server/models/SuperAdminAuditLog.model.js        REMOVED (superseded)
src/server/services/superAdminAudit.service.js       REMOVED (superseded)
src/server/constants/superAdmin.js                   SUPER_ADMIN_AUDIT_ACTION/TARGET_TYPE enums removed (dead
                                                        after the migration below); BUSINESS_ACCOUNT_STATUS/
                                                        PLATFORM_USER_STATUS untouched
src/lib/superAdmin.js                                SUPER_ADMIN_AUDIT_ACTION_LABELS removed (unused after the
                                                        migration; lib/auditLog.js's AUDIT_ACTION_LABELS covers
                                                        the same 4 actions plus every other one)
src/server/services/platformAdmin.service.js         setBusinessActiveStatus/setPlatformUserStatus now call
                                                        recordAuditEvent instead of the removed
                                                        recordSuperAdminAction — businessId on both calls is the
                                                        *target's* business (not the Super Admin actor's, who
                                                        has none), so a suspended/reactivated business or a
                                                        disabled/enabled staff account shows up in that
                                                        business's own tenant audit log too, not just the
                                                        platform-wide one
src/server/services/auth.service.js                  registerBusinessOwner (+BUSINESS_CREATED, +USER_CREATED,
                                                        written inside the registration transaction),
                                                        registerCustomer (+USER_CREATED, +CUSTOMER_CREATED),
                                                        login (+USER_LOGIN on success; +USER_LOGIN_FAILED on
                                                        every rejection path — unknown email, wrong password
                                                        [logged once per matched candidate account so each
                                                        affected business sees the attempt against its own
                                                        account], business-disambiguation mismatch, suspended
                                                        business — using anonymousActor() since none of these
                                                        ever produced a real authenticated user), logout
                                                        (+USER_LOGOUT, now loads the User doc instead of a bare
                                                        updateOne so the actor can be snapshotted)
src/server/services/customer.service.js              createCustomer (+CUSTOMER_CREATED), updateCustomer
                                                        (+CUSTOMER_UPDATED, previous vs. new name/phone/email)
src/server/services/deliveryStaff.service.js         createDeliveryExecutive (+USER_CREATED,
                                                        +DELIVERY_STAFF_CREATED, written inside its transaction)
src/server/services/order.service.js                 createOrder (+ORDER_CREATED, written inside its
                                                        transaction), updateOrderPaymentStatus
                                                        (+PAYMENT_STATUS_CHANGED)
src/server/services/orderStateMachine.service.js     changeOrderStatus — the single choke point for every
                                                        order-status transition (architecture #8) — now also
                                                        writes one AuditLog entry per transition, inside the
                                                        same transaction as its OrderStatusHistory insert:
                                                        ORDER_CANCELLED when toStatus is CANCELLED,
                                                        ORDER_STATUS_CHANGED otherwise. This is the one place
                                                        that guarantees every status change is audited
                                                        regardless of which higher-level feature triggered it
                                                        (manual status change, assignment, retry, delivery
                                                        execution, proof-of-delivery completion — all funnel
                                                        through here)
src/server/services/deliveryAssignment.service.js    assignDeliveryStaff (+DELIVERY_ASSIGNED for the PENDING
                                                        branch, +DELIVERY_REASSIGNED for the ASSIGNED-swap
                                                        branch, written inside its transaction), retryDelivery
                                                        (+DELIVERY_REASSIGNED always — even a same-executive
                                                        "schedule retry" is a real reassignment decision worth
                                                        its own entry, tagged `metadata.isRetry: true` +
                                                        scheduledAt, distinct from the ORDER_STATUS_CHANGED
                                                        changeOrderStatus already writes for the same call)
src/server/services/deliveryExecution.service.js     completeDelivery (+PROOF_OF_DELIVERY_SUBMITTED, written
                                                        before the status flip — same "capture data, then
                                                        transition" ordering this function already used for the
                                                        proof record itself), reportDeliveryFailure
                                                        (+DELIVERY_ATTEMPT_CREATED, same before-the-flip
                                                        ordering), collectCodPayment (passes actor+meta through
                                                        to payment.service.js), startDelivery/markArrived/
                                                        verifyDeliveryOtp (meta threaded through to their
                                                        changeOrderStatus calls for IP/UA capture on the
                                                        ORDER_STATUS_CHANGED entries — no new action needed,
                                                        orderStateMachine.service.js already logs those)
src/server/services/payment.service.js               recordCodCollection (+COD_COLLECTED — a more specific
                                                        action than the generic PAYMENT_STATUS_CHANGED, chosen
                                                        deliberately per this feature's explicit event list),
                                                        verifyOnlinePayment (+PAYMENT_STATUS_CHANGED),
                                                        handleRazorpayWebhook (+PAYMENT_STATUS_CHANGED for both
                                                        payment.captured/payment.failed, actor is a SYSTEM
                                                        sentinel since a webhook has no human actor — best-
                                                        effort/try-caught, same never-throw posture as
                                                        syncInvoiceStatusOnPayment right above it, so a logging
                                                        hiccup can never turn an already-2xx'd webhook delivery
                                                        into a Razorpay retry)
src/server/services/invoice.service.js               generateInvoiceForOrder (+INVOICE_GENERATED, +actor/+meta
                                                        params — actor is the user whose action triggered
                                                        generation, e.g. completing a delivery, since this
                                                        function itself has no human actor of its own)
src/server/services/business.service.js              updateBusinessProfile/updateDeliverySettings/
                                                        updateOrderSettings/updateStaffPermissions all now log
                                                        BUSINESS_SETTINGS_CHANGED via one shared
                                                        logSettingsChange helper (previous vs. new sanitized
                                                        snapshot of just the section that changed, tagged
                                                        `metadata.section`)
~25 route files                                      retrofitted to call `getRequestMeta(request)` and pass it
                                                        (or a full `meta` object) down to whichever service
                                                        function above now accepts it — every mutation route
                                                        this feature audits captures IP + User-Agent
src/lib/auditLog.js                                  NEW — client-safe AUDIT_ACTION_LABELS/VALUES,
                                                        AUDIT_ENTITY_TYPE_LABELS/VALUES, getAuditActionBadgeVariant
                                                        (danger/warning/success/info by action semantics)
src/components/auditLog/                             NEW — AuditLogPage (shared list+filters, parametrized by
                                                        `apiPath`/`showBusiness` exactly like InvoiceTable's
                                                        business/customer split), AuditLogTable, AuditLogDetailModal
                                                        (previous/new state + metadata as formatted JSON, IP/UA —
                                                        read-only, no fresh-mount-per-open reset needed since it
                                                        has no form state), AuditLogListSkeleton
src/app/(app)/audit-log/page.js                       NEW — Business Owner/Manager, no extra RequireAuth role
                                                        wrapper (same pattern as Customers/Settings — the API's
                                                        withPermission gate is authoritative)
src/app/(app)/super-admin/audit-log/page.js           NEW — fills the gap the Super Admin Platform section
                                                        flagged (API existed, no page/nav link ever did);
                                                        wrapped in `<RequireAuth roles={["SUPER_ADMIN"]}>` like
                                                        every other super-admin page
src/components/layout/Sidebar.jsx                     +"Audit Log" (MANAGEMENT_ROLES) and +"Audit log"
                                                        (SUPER_ADMIN_ROLES) nav entries
```

**Design decisions worth knowing before extending this:**

- **One unified model, not two.** The event list this task specified spans both tenant-scoped actions
  (customer/order/delivery/payment CRUD) and Super Admin platform actions (business suspend, user disable) —
  rather than keeping the pre-existing narrow `SuperAdminAuditLog` running alongside a new tenant-only log,
  `SuperAdminAuditLog` was retired and folded into one `AuditLog` model that both scopes share. The alternative
  (tenant-scoped model + a raw-`.collection` bypass for Super Admin's cross-tenant read, mirroring
  `getPlatformDashboard`'s existing precedent) was considered and rejected: `AuditLog` legitimately has
  business-less entries (an anonymous failed login with no resolvable account), so a strict `tenantScope`
  guard would have been wrong for writes too, not just Super Admin's read — the `User.model.js`-style
  exemption (isolation enforced in the service layer, not the model layer) fits better here.
- **`businessId` is always passed explicitly to `recordAuditEvent`, never inferred from the actor.** A Super
  Admin suspending Business X writes `businessId: business._id` (the *target*), not the actor's own (Super
  Admin has none) — this is what makes the suspended business's own Owner able to see "why was I suspended" in
  their own tenant audit log, verified live (see below), not just something Super Admin can see platform-wide.
- **`orderStateMachine.service.js`'s `changeOrderStatus` is the single audited choke point for order status.**
  Rather than adding an `ORDER_STATUS_CHANGED`/`ORDER_CANCELLED` call at every one of the ~8 call sites that
  eventually reach it (manual status change, first assignment, reassignment, retry, start/arrive/verify/
  complete delivery, report failure), the entry is written once, inside `changeOrderStatus` itself, in the
  same transaction as its `OrderStatusHistory` insert — this guarantees no order-status audit gap can ever
  open up as new features add new callers, the same "one place, can't be bypassed" reasoning that made this
  function architecture decision #8's single writer of `Order.status` in the first place. Feature-specific
  actions (`DELIVERY_ASSIGNED`, `DELIVERY_ATTEMPT_CREATED`, `PROOF_OF_DELIVERY_SUBMITTED`, etc.) are additional,
  more specific entries layered on top at their own call sites, not a replacement for the generic one — an
  assignment produces both `DELIVERY_ASSIGNED` and `ORDER_STATUS_CHANGED`, deliberately, since they're two
  distinct meaningful facts about the same action.
- **Audit writes ride inside the same Mongo transaction as the mutation they document, wherever one already
  exists** (order creation, delivery-staff creation, business registration, status changes, reassignment) —
  same "atomic with the write" posture `OrderStatusHistory` already established, via `recordAuditEvent`'s
  optional `session` param. Where no transaction exists (settings changes, single-document updates), it's a
  plain awaited call — always awaited, never fire-and-forget, since (per the now-removed
  `recordSuperAdminAction`'s own comment, carried forward) a lost audit entry is exactly the failure this
  feature exists to prevent. The one deliberate exception is the Razorpay webhook's audit write, which is
  best-effort/try-caught — a logging hiccup there must never turn an already-processed, already-2xx'd webhook
  delivery into an unwanted Razorpay retry, the same never-throw posture `syncInvoiceStatusOnPayment` already
  uses for the same handler.
- **Failed logins are attributed as precisely as the login flow itself can attribute them.** A wrong password
  against an email that matches accounts at multiple businesses logs one `USER_LOGIN_FAILED` entry *per
  matched candidate account* (each with that account's own `businessId`), not one ambiguous global entry — so
  each affected business sees the attempted intrusion against its own account in its own tenant audit log.
  An unknown email, a business-disambiguation mismatch, and a suspended-business rejection all still produce an
  entry (with `businessId: null` for the first two, since there's no real account to attribute them to), using
  a `role: "ANONYMOUS"` actor sentinel (`anonymousActor()`) rather than `null` — the actor is a real login
  attempt, just never an authenticated one.
- **Immutability is enforced twice, not once.** No route or service anywhere exposes an update/delete on
  `AuditLog` (the application-level guarantee), *and* the model's own schema throws on any `updateOne`/
  `updateMany`/`findOneAndUpdate`/`deleteOne`/`deleteMany`/`findOneAndDelete` query op or a `save()` on an
  existing (non-`isNew`) document — a second, DB-level backstop matching this task's explicit "must not be
  editable through normal application APIs" requirement, in the same throw-not-`next(err)` style Mongoose 9's
  `tenantScope` plugin already uses.
- **A new `viewAuditLog` `STAFF_PERMISSION` key gates the tenant route**, rather than a bare
  `withRole(OWNER, MANAGER)` — audit logs can reveal what other staff did, financial changes, and settings
  history, meaningfully more sensitive than the existing `viewAnalytics`-gated analytics dashboard, so it gets
  the same fine-grained, Owner-revocable treatment. Defaults `true` like every other `STAFF_PERMISSION` key
  (installing this feature changes nothing for a business that never opens Settings); the `StaffPermissionsForm`
  component needed no code change at all — it's driven entirely off the `STAFF_PERMISSION_FIELDS` array in
  `lib/businessSettings.js`, so adding one entry there was sufficient. **Not covered**: an actual "Manager
  denied" test — this app still has no way for an Owner to create a Manager account (a known, pre-existing gap
  flagged in the Business Settings and Super Admin Platform sections above), so the deny path could only be
  exercised by inserting a `BUSINESS_MANAGER` `User` document directly, which wasn't done here; the allow path
  (Owner sees the log, non-Manager/non-Owner roles 403 via the underlying `withPermission`→`withRole` gate) was
  verified.
- **`Business.model.js`'s embedded `staffPermissionsSchema` gained a field on an already-running dev
  process, and the running server kept returning `undefined` for it until restarted** — a real Mongoose+Next.js
  dev-mode gotcha worth remembering: `mongoose.models.Business || mongoose.model(...)` is idempotent-safe
  against Next.js Fast Refresh re-executing a route module, but `mongoose` itself lives in `node_modules` and
  is a true singleton across the whole dev process — once `mongoose.models.Business` is registered from the
  *first* time the module ever loaded, editing the schema afterward has no effect until the Node process
  itself restarts (Fast Refresh reloads the *route* module, not the `mongoose` package's internal registry).
  Any future schema-shape change to an *existing* model (not a brand-new one, which registers correctly on
  first load) needs a dev-server restart to take effect, not just a file save — confirmed by this exact
  symptom (`viewAuditLog: undefined` in a fresh business's settings response) and fixed by killing the stale
  process and starting a new one.

**Verified (2026-08-16):** two scripted smoke tests (Node native `fetch`, per-session cookie jars, same pattern
as every prior phase) against a live dev server, 50 assertions total, all passing. Tenant-level (35 assertions):
registering a business produces `BUSINESS_CREATED`+`USER_CREATED`; a wrong-password login attempt produces
`USER_LOGIN_FAILED`; a correct login produces `USER_LOGIN`; customer create/update produce `CUSTOMER_CREATED`/
`CUSTOMER_UPDATED`; delivery-executive create produces `USER_CREATED`+`DELIVERY_STAFF_CREATED`; order create
produces `ORDER_CREATED`; assignment produces `DELIVERY_ASSIGNED`; a manual status change and a cancellation
produce `ORDER_STATUS_CHANGED`/`ORDER_CANCELLED`; a business-settings PATCH produces
`BUSINESS_SETTINGS_CHANGED`; logout produces `USER_LOGOUT`; all 13 of these action types are present in the
business's own `GET /audit-logs` response; filtering by `action`, by `search` (actor name), and by `entityType`
each correctly narrow the result set; a second, unrelated business's audit log contains none of the first
business's entries (tenant isolation) while correctly containing its own; and an unauthenticated request to
`GET /audit-logs` is rejected 401. Super Admin/platform-level (15 assertions): suspending then reactivating a
business produces `BUSINESS_SUSPENDED`/`BUSINESS_ACTIVATED` in the platform-wide log, filterable down to that
one business via `?businessId=`, alongside that business's own pre-existing `BUSINESS_CREATED` entry; **the
same two entries also appear in the affected business's own tenant `GET /audit-logs`**, confirming the
businessId-is-the-target (not the actor's) design decision above actually works; a non-Super-Admin gets 403
from `GET /super-admin/audit-log`; and an unfiltered platform-wide query spans multiple distinct businesses in
one result set (confirmed via the `business: {id, name}` field on each entry, populated from a real
cross-tenant `.populate()` call — `AuditLog` needs no `tenantScope` bypass for this, unlike
`getPlatformDashboard`'s raw-`.collection` workaround for actually-tenant-scoped models). `npm run lint` and
`prettier --write` are clean over every new/changed file. `/audit-log` and `/super-admin/audit-log` both
confirmed to server-render (HTTP 200, no Next.js error-overlay markers, correct page title) with real session
cookies for both roles — same SSR-only verification level as every prior phase. **Not verified: interactive
browser testing** (no browser automation tool available this session, same limitation as every phase before
it) — the filter row's four/five inputs, the action/entity `<select>` dropdowns, clicking a table row to open
`AuditLogDetailModal`, the JSON-formatted previous/new-state blocks' appearance, and responsive breakpoints
have not been visually clicked through.

## What's built so far — Data Management (server-side search/filter/sort/pagination), complete

Every list view already had basic pagination and some filters from whichever session first built each feature;
this task closed three gaps that existed identically across all of them — **no server-side sorting anywhere**
(every list was hardcoded, e.g. `.sort({createdAt:-1})`), **no URL-persisted filter state** (every page used
local `useState`, so a reload or a shared link lost your search/filters), and **no reusable filter UI** (every
page hand-rolled its own `<select>`/date inputs; `buildPagination`/`escapeRegex` were copy-pasted into 8 separate
service files). Applied to Orders, Customers, Delivery Staff, Payments, Invoices, Notifications, and Audit Logs.
"Deliveries" was intentionally **not** built as a separate page — folded into Orders via a new delivery-executive
filter, since Order already denormalizes delivery status (user decision, this session).

```
src/server/utils/queryHelpers.js               # NEW — escapeRegex/buildPagination/buildDateRangeFilter/
                                                #   buildNumberRangeFilter/buildSortOption, replacing 8
                                                #   independently-duplicated buildPagination/escapeRegex copies.
                                                #   buildSortOption is the ONLY place any `.sort()` object is
                                                #   built — sortBy is validated by a zod enum first, then
                                                #   re-checked against a per-service allowlist here.
src/server/services/searchResolvers.js          # NEW — resolveCustomerIdsByText/resolveOrderIdsByNumber,
                                                #   extracted from near-identical logic duplicated in
                                                #   order.service.js and invoice.service.js; also now backs
                                                #   Payments' new search.
src/lib/hooks/useListQueryState.js              # NEW — URL-synced replacement for each list page's local
                                                #   filter/sort/page useStates (see design notes below).
src/components/ui/{SearchInput,FilterDropdown,DateRangeSelector,NumberRangeSelector,SortControl}.jsx  # NEW —
                                                #   the reusable Search input / Filter dropdown / Date range
                                                #   selector / Sort controls this task asked for.
src/components/ui/Pagination.jsx                # +optional page-size selector (onLimitChange/limitOptions),
                                                #   backward compatible (existing callers unaffected).
src/server/validation/{order,customer,deliveryStaff,payment,invoice,notification,auditLog}.validation.js
                                                #   +sortBy/sortOrder (allowlisted enums) on every list schema;
                                                #   +deliveryStaffId/amountMin/amountMax (Orders), +dateFrom/
                                                #   dateTo (Customers, Delivery Staff), +search/amountMin/
                                                #   amountMax (Payments — had neither before), +type/dateFrom/
                                                #   dateTo (Notifications).
src/server/services/{order,customer,deliveryStaff,payment,invoice,notification,auditLog}.service.js
                                                #   list functions extended accordingly (see design notes).
src/server/models/{Order,Customer,DeliveryStaff,Payment,Invoice,Notification}.model.js  # new compound indexes
                                                #   for the new filter/sort combinations (additive only — no
                                                #   existing index dropped or renamed).
src/components/{orders,customers,deliveryStaff,payments,invoices,notifications,auditLog}/*Page.jsx  # migrated
                                                #   to useListQueryState + the new reusable filter components.
src/app/(app)/{orders,customers,delivery-staff,payments,invoices,notifications,audit-log,
  super-admin/audit-log}/page.js                # wrapped in <Suspense> — useSearchParams() (used by the new
                                                #   hook) requires it or `next build` fails.
```

**Design decisions worth knowing before extending this:**

- **`useListQueryState`'s scope is deliberately narrow**: it replaces only the filter/sort/page state layer.
  It does **not** touch a page's existing `{status, data, error}` fetch-result state or its `reloadKey`/`retry()`
  pattern — those are untouched; the existing race-safe fetch `useEffect` (with its `ignore` flag) is simply
  re-keyed off `values.search`/`values.status`/etc. instead of local `useState`s. Free-text search still debounces
  exactly the way every page already did before this hook existed (a local `searchInput` `useState` + a
  `useEffect` whose `setTimeout` callback calls `setValue("search", trimmed)`) — the hook itself has no built-in
  debouncing. `setValue` writes to both local state and the URL (`router.replace(..., {scroll:false})`)
  synchronously inside whatever DOM event handler called it (a `<select>`/`<input>` `onChange`, or the debounce
  effect's `setTimeout` callback) — never inside a bare `useEffect` body, so this codebase's `react-hooks/
  set-state-in-effect`/`react-hooks/refs` lint rules (see the stack-gotchas note below) are respected without
  needing any special-casing. **Known simplification**: browser back/forward does not reactively resync `values`
  from the URL (it's only read once, on mount, via a lazy `useState` initializer) — reload/share both work
  correctly, "back button restores the previous filter state after it changed" does not. Revisit if that's ever
  reported as wanted.
- **Delivery Staff's "sort/filter by delivery performance" required switching its list function from a plain
  `find().populate()` to a single aggregation pipeline** (`deliveryStaff.service.js`'s `listDeliveryExecutives`)
  — `completedDeliveries`/`totalDeliveries`/`completionRatePercent` are computed per staff member via a `$lookup`
  into `Order` (joined on the same denormalized `Order.deliveryStaffId` field
  `getDeliveryExecutivePerformanceMetrics` already used for a single staff member, not `Delivery.assignedStaffId`)
  with a `$group` *inside* the lookup's own sub-pipeline (not by embedding the full matched-orders array) so it
  stays cheap regardless of how many orders a staff member accumulates over time, then `$facet` for
  skip/limit + count in one round trip. Using one pipeline for *every* sort (not just when `sortBy=performance`)
  also fixed a real pre-existing bug: the old `find+populate` path's `total` count could include staff whose
  linked `User` no longer resolves, since orphans were only filtered out client-side *after* counting — the new
  pipeline's non-preserving `$unwind` on the joined `user` drops them before `$facet`'s own count runs.
- **Real bug found and fixed while smoke-testing the above aggregation**: `getTenantId(user)` (`server/utils/
  tenant.js`) returns `String(user.businessId)` — a **plain string**, not a Mongoose ObjectId. Every other
  tenant-scoped query in this codebase is a `.find()`/`.countDocuments()`/etc., which Mongoose auto-casts against
  the schema, so the string has always worked fine there. **`.aggregate()` does NOT get this auto-casting** — a
  `$match: {businessId: tenantIdString}` (or an `$expr` equality inside a `$lookup` sub-pipeline) silently
  matches **zero documents** against a real ObjectId-typed field, with no error thrown (confirmed by reproducing
  it directly against both the raw MongoDB driver and live Mongoose — a bare string in `$match` returns `[]`,
  wrapping it in `new mongoose.Types.ObjectId(tenantId)` returns the expected rows). Fixed in
  `listDeliveryExecutives` by building a `tenantObjectId = new mongoose.Types.ObjectId(tenantId)` once and using
  it in both the top-level `$match` and the nested `$expr`. **Any future aggregation pipeline added to this
  codebase must do the same** — this is the only place today that calls `.aggregate()` outside
  `analytics.service.js`/`dashboard.service.js`/`platformAdmin.service.js` (which already happened to construct
  their `$match` values as real ObjectIds, not strings, so they never hit this). The bug was caught by this
  session's own smoke test (a staff member with a known, freshly-assigned order showing `totalDeliveries: 0`
  instead of `1`) before being committed — worth remembering that "0 rows, 200 OK, no server error" is exactly
  what a tenant-scoped aggregate silently mismatching businessId types looks like, not just "no data yet."
- **Orders' delivery-executive filter also enriches the list response** with `deliveryStaffId`/
  `deliveryExecutiveName` (batch-resolved the same Map-based way customer/payment names already were) so the new
  `OrderTable` "Executive" column and the delivery-executive `FilterDropdown` (populated from `GET
  /delivery-staff?limit=100&status=ALL`, fetched once independent of the list's own filters) both have something
  to show without an extra per-row request.
- **Payments gained `search` and `amountMin`/`amountMax` from nothing** (it previously had neither) — search
  reuses `resolveCustomerIdsByText`/`resolveOrderIdsByNumber` from the new shared `searchResolvers.js`, plus a
  direct regex match on `gatewayTransactionId` (Payment's own reference field, not resolvable via another
  collection).
- **Audit Logs' search was widened from actor-name-only to `$or:[{actorName},{entityLabel}]`**, and its date-range
  filter now goes through the same `buildDateRangeFilter` every other entity uses — its own hand-rolled version
  never applied the end-of-day bump the others do, so a `dateTo` of "today" silently excluded today's entries;
  now consistent. `sortBy` was deliberately **not** added for Audit Logs/Notifications beyond `sortOrder` — there
  is only one meaningful sort field (`createdAt`) for either, so a `SortControl` field-picker would be a dropdown
  with one option; both pages just expose a plain asc/desc toggle button instead.
- **Indexes are additive only** — every new compound index (e.g. `Order` +`{businessId,totalAmount}`, `Customer`
  +`{businessId,createdAt:-1}`, `DeliveryStaff` +`{businessId,joinedAt:-1}`, `Payment` +`{businessId,amount}`,
  `Invoice` +`{businessId,createdAt:-1}`, `Notification` +two variants for isRead-omitted/type-filtered queries)
  was added alongside existing ones, nothing dropped or renamed, so there's no `syncIndexes()`/migration step to
  run — Mongoose creates the missing ones on next connect (`autoIndex` is on in dev).

**Verified (2026-08-16):** `npm run lint` clean over every changed file; `npx next build --webpack` succeeds with
all 8 touched routes prerendering as static (confirms the new `<Suspense>` boundaries around `useSearchParams()`
are correctly placed — this was a real new requirement the migration introduced, not present before). A
40-assertion scripted smoke test (Node native `fetch`, per-session cookie jars, same established pattern as every
prior phase's smoke test) against a live dev server covering: Orders sortBy=totalAmount asc/desc, amountMin/
amountMax range, deliveryStaffId filter (incl. malformed-id 400 rejection) with `deliveryExecutiveName` correctly
enriched, search matching a customer by name; Customers sortBy/sortOrder accepted, a future `dateFrom` correctly
yielding zero rows; Delivery Staff performance aggregation returning correct `totalDeliveries`/
`completedDeliveries` for two independently-assigned executives (the ObjectId-cast bug above was caught and fixed
here); Payments' new search (by customer name) and amountMin range; Invoices' new sortBy accepted; Notifications'
new `type` filter; Audit Logs' widened search (matching an order number via `entityLabel`, not just actor name)
and `sortOrder=asc`. **Cross-tenant isolation reconfirmed end-to-end for every new capability**: a second,
freshly-registered Business B gets zero rows searching for Business A's customer/order/staff names, filtering by
Business A's real `deliveryStaffId`, or hitting the (previously-buggy) delivery-staff performance aggregation —
all 40 assertions passed. **Not verified: interactive browser testing** (no browser automation tool available
this session, same limitation as every prior phase) — the new `SearchInput`/`FilterDropdown`/`DateRangeSelector`/
`NumberRangeSelector`/`SortControl` components' actual appearance, the URL updating live as filters change, and
responsive layout of the now-denser filter rows have not been visually clicked through.

## What's built so far — Automated Test Suite, complete

A four-layer suite (unit, API/integration, security, E2E) covering the business logic and workflows built through
Delivery Attempt & Retry Management. Full strategy, rationale, and how-to-run in **TESTING.md** — read that file
first, this section is a pointer to it plus what verifying it end-to-end turned up.

```
tests/setup/            # shared: in-memory MongoDB (mongodb-memory-server) global setup for both the unit
                         #   suite and the integration/security suite's live next dev server, env-var handoff
                         #   (tests/config/env.js validates process.env at import time, so the Mongo URI a
                         #   globalSetup discovers dynamically must land in process.env before any test file's
                         #   own imports run — see envFile.js's doc comment), OTP-log tailing, DB fixture helpers
tests/unit/              # 57 tests, Vitest, real Mongoose models/services in-process, no HTTP layer
tests/integration/       # 49 tests, Vitest + real fetch, against a real (isolated) next dev server
tests/security/          # 29 tests, same live-server harness as integration
tests/e2e/                # 1 Playwright spec (10 steps), against a real PRODUCTION BUILD, real browser
vitest.unit.config.js / vitest.integration.config.js / playwright.config.js
```

Dependencies added: `vitest`, `mongodb-memory-server`, `@playwright/test` (dev only). `next.config.mjs` gained an
opt-in `NEXT_TEST_DIST_DIR` env override (unset in every normal `dev`/`build`/`start` — changes nothing outside
test runs) so a test server's `next dev`/`next build` lock file, cache, and build output live in their own
directory instead of the real `.next`, letting the suite run **while a real `next dev` is open** on port 3000
against real `deliverflow_dev` with zero interference either direction — verified live (the real dev server's PID
changed once, mid-session, from a benign Turbopack config-reload restart triggered by editing `next.config.mjs`
itself, and was otherwise never touched; still serving on 3000 with the same Mongo connection throughout).

**Design decisions worth knowing before extending this:**

- **No suite ever reads `MONGODB_URI`/`.env.local`.** Every layer gets a freshly-created in-memory MongoDB replica
  set (single node — enough for `withOptionalTransaction`, which needs a replica set) via `mongodb-memory-server`,
  destroyed on teardown. This is real MongoDB, not a mock — the `tenantScope` plugin, unique indexes, and
  transactions all genuinely run.
- **Unit tests call real service functions directly** (`orderStateMachine.service.js`, `deliveryAssignment
  .service.js`, `deliveryExecution.service.js`, `invoice.service.js`, `payment.service.js`, `business.service.js`)
  — everything EXCEPT `auth.service.js`'s register/login/logout/refresh, which call `next/headers`' `cookies()`
  and therefore need a real Next.js request context. Those four are integration-tested instead, over real HTTP.
  This is also why integration/security tests never import server code directly and always go through `fetch` —
  consistency, and it's the only way to exercise the auth cookie flow at all.
- **Integration/security tests boot a real `next dev` server as a child process** (`tests/setup/globalSetup
  .integration.js`) rather than calling route handlers in-process — matches this project's own established manual
  verification pattern (every "Verified" note earlier in this file describing a "scripted smoke test... against a
  live dev server" was doing this by hand; the suite formalizes it). A hand-rolled fetch + per-session cookie-jar
  client (`tests/integration/helpers/apiClient.js`) plays the same role `curl`/Node `fetch` scripts did in every
  prior phase's manual verification.
- **OTP codes are recovered by tailing the live server's stdout**, not a direct DB read. The app has no real SMS
  provider configured (Twilio is unimplemented) — OTP dispatch falls back to a `[DEV SMS] to <phone>: ... OTP is
  <code>` console log, which is exactly what a test needs anyway (the same signal a real customer's phone would
  receive). `otp.codeHash` is bcrypt-hashed and genuinely unrecoverable from the DB, so this is the only channel.
- **The Razorpay gateway itself is never called.** `initiateOnlinePayment`/`verifyOnlinePayment` need a live
  gateway and are untested; the webhook path (signature verification + idempotent apply — the actually
  security-sensitive half, see Payments' own design notes above on why the webhook is the authoritative source of
  truth) is fully covered offline using a dummy `RAZORPAY_WEBHOOK_SECRET` the tests control, real HMAC-SHA256.
- **The E2E suite runs against a production build (`next build && next start`), not `next dev`.** First attempt
  used `next dev` and was flaky — a single long journey hits dozens of distinct routes exactly once each, and
  Turbopack's on-demand per-route compilation (each first visit costing ~1-5s+) occasionally stacked up past
  reasonable timeouts. Production build pays that cost once in setup instead; the actual run is now a consistent
  ~12s.
- **A real bug was found and fixed while getting the E2E test green**: `src/lib/hooks/useListQueryState.js` (the
  URL-synced filter/sort/page state shared by every list page) called `router.replace()` **inside** a `setValues`
  updater function — a React anti-pattern (side effects don't belong inside state-updater functions) that
  manifested as `<Link>` clicks on the Orders list silently doing nothing right after that page's own
  debounced-search effect fired its own `router.replace()`. Fixed by moving the replace into its own `useEffect`
  keyed on the state it syncs — the idiomatic placement for a "synchronize with an external system" side effect.
  This is the first interactive-browser confirmation this bug existed; every prior phase's verification was
  API-level/SSR-level only (see this file's own repeated "Not verified: interactive browser testing" notes), so
  it's plausible this silently affected manual use of the Orders/Customers/Delivery Staff pages' filters all
  along. Full explanation in the file's own comment and in TESTING.md.
- **The E2E golden path is the first real interactive-browser pass** this file's "Before shipping" note (below)
  has been asking for — it covers customer creation, order creation, delivery-executive creation, assignment,
  the full delivery-execution flow (start/arrive/OTP/signature-canvas/photo-upload/GPS-mock/complete), payment
  status viewing, invoice viewing, and analytics viewing, all via real clicks/fills/drags in a real Chromium
  browser. It does not cover every screen listed in that note (Notifications, Live Tracking, Complaint
  Classification, Settings, Super Admin UI, responsive breakpoints, the Razorpay Checkout modal are still
  unverified interactively) — see TESTING.md's "Known gaps" for what's deliberately out of scope and why.

**Verified (2026-08-17):** all four suites green together in one sitting — unit 57/57, integration 49/49, security
29/29, E2E 1/1 (re-run twice for reliability, both passed, ~12s each). `npm run lint` and `npx prettier --write`
clean across every new/changed file, including the app-code fix to `useListQueryState.js`. Confirmed no test
server or database process is left running after any suite exits, including on a mid-run failure (Windows process
tree killed via `taskkill /t /f`, not just signaled) — checked directly via `netstat`/`tasklist` before and after
full runs.

## Where we left off / next step

Auth + RBAC + tenant isolation, Customer Management, Delivery Staff Management, Order Management, Delivery
Assignment, Delivery Execution (incl. full Proof of Delivery), Payments (COD + Razorpay online), Notifications
(Phase 4, in-app), Live Tracking (Phase 5), Analytics (Phase 6 — `src/components/analytics/`,
`analytics.service.js`, `/analytics`, an enabled Sidebar link, and a real dashboard exist in the codebase, but no
"What's built so far" section for it was ever added to this file in whatever session built it — a pre-existing
documentation gap, not something to assume is unbuilt), AI-Assisted Complaint Classification (Phase 7 slice 1),
Invoice Management, Delivery Attempt & Retry Management, Business Settings, Super Admin Platform, Data
Management (server-side search/filter/sort/pagination, see its section above), and an Automated Test Suite (see
its section above — unit/integration/security/E2E, TESTING.md) are done. None of this is committed yet (check
`git log`/`git status` for current state). Per AGENTS.md's explicit instruction, the AI module is scoped to solving one real
operational problem (complaint triage) and deliberately not a chatbot — any further Phase 7 work should keep that
same shape (one bounded, structured call per real problem) rather than growing into a general assistant. Before
any of this goes live: get a real `ANTHROPIC_API_KEY` and confirm a live classification (see the Complaint
Classification section above); register a real Razorpay account, set `RAZORPAY_KEY_ID`/`KEY_SECRET`/
`WEBHOOK_SECRET` in the real deploy environment, and point a Razorpay webhook endpoint at
`{APP_URL}/api/v1/webhooks/razorpay` subscribed to at least `payment.captured` and `payment.failed`; if/when a
real SMS/WhatsApp/push channel is wanted, get credentials first and implement the matching branch in
`notification.service.js`'s `dispatchNotification`; if/when live tracking needs to feel more real-time than a
15-30s poll, `tracking.service.js`'s read/write functions are already shaped so a WebSocket/SSE layer can be
added without changing them (see the Live Tracking section above); if invoices ever need a real PDF (letterhead,
print-perfect layout) rather than a browser print-to-PDF HTML document, that's a new justified dependency
decision, not a code change to `renderInvoiceHtml`'s current shape; **there is no way for a Business Owner to
create a Business Manager account anywhere in this app** (Business Settings' Staff Permissions section
configures what a Manager *can do*, but nothing creates one — see that section's design notes) — a Manager
management feature (create/list/deactivate, mirroring Delivery Staff Management's shape) is the natural next
build, and probably a prerequisite before Staff Permissions is useful to a real user.
**Update:** the Automated Test Suite section above added the first real interactive-browser coverage (Playwright,
`tests/e2e/goldenPath.spec.js`) — customer creation, order creation, delivery-executive creation, assignment, and
the full delivery-execution flow (start/arrive/OTP entry/signature drawing/photo capture/GPS prompt-mocking/
complete), plus viewing payment status/invoice/analytics afterward, are now genuinely click-tested, not just
API/SSR-verified, and it's what caught the `useListQueryState.js` router bug documented there. Still needed before
shipping: the same kind of pass for Notifications, Live Tracking, Complaint Classification, Business Settings'
tabs/Switch toggles, Super Admin's UI (suspend/disable modals' reason textarea), the Razorpay Checkout modal
(can't be driven without a real gateway — see TESTING.md's "Known gaps"), the Report Failed Delivery modal, the
Retry Delivery modal's executive picker, the failure-reason chart, the notification bell dropdown, the
location-sharing indicator, the Live Tracking table's map links, the AI Analysis card's states, the invoice
Download button, and responsive breakpoints generally — only API-level and SSR-level verification has been done
for those so far. Also still true: **there is no way for a Business Owner to create a Business Manager account anywhere in
this app** (Business Settings' Staff Permissions section configures what a Manager *can do*, but nothing creates
one) — a Manager management feature (create/list/deactivate, mirroring Delivery Staff Management's shape) is the
natural next build. To create the first real Super Admin in any environment, run `npm run create-super-admin --
--name="..." --email=... --password=...` (see scripts/create-super-admin.js).
