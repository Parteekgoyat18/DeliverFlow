import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

// Public marketing page at "/". Unauthenticated visitors land here;
// authenticated users are redirected straight to /dashboard by proxy.js
// before this ever renders, so this component never needs auth state and
// stays a plain server-rendered page (no "use client", nothing to hydrate
// for a logged-in session).

const FEATURES = [
  {
    title: "Enforced order lifecycle",
    description:
      "Every order moves through a validated state machine — Pending, Assigned, Out for Delivery, Arrived, OTP Verified, Delivered — with a full timestamped, per-actor history. Invalid jumps are rejected server-side, not just hidden in the UI.",
  },
  {
    title: "Proof of delivery that holds up",
    description:
      "Delivery executives confirm handoff with a customer-verified OTP, a captured signature, a photo, and GPS coordinates — stored privately and served only through signed, time-limited URLs.",
  },
  {
    title: "Live delivery tracking",
    description:
      "Owners and managers see active deliveries on a map as executives move, with a rate-limited location feed that won't drown the database in writes.",
  },
  {
    title: "Payments, done both ways",
    description:
      "Cash-on-delivery collection and real Razorpay online payments, reconciled through a signature-verified, idempotent webhook so a retried delivery can never double-charge or double-credit.",
  },
  {
    title: "Role-based access, enforced twice",
    description:
      "Business Owners, Managers, Delivery Executives, Customers, and platform Super Admins each see only what their role allows — checked server-side on every request, not just hidden in the sidebar.",
  },
  {
    title: "Strict multi-tenant isolation",
    description:
      "Every tenant-owned record is scoped to its business at the database layer. A business can never read, list, or modify another business's data — even via a manipulated request ID.",
  },
  {
    title: "Audit trail you can actually trust",
    description:
      "Every meaningful action — status changes, assignments, settings edits, login attempts — is written to an append-only audit log that no application code path can edit or delete.",
  },
  {
    title: "AI-assisted complaint triage",
    description:
      "Customer complaints are automatically classified by category and severity to help managers prioritize what needs attention first — one bounded, structured call solving one real problem, not a chatbot bolted on for show.",
  },
];

const ROLES = [
  {
    name: "Business Owner / Manager",
    description:
      "Run the operation: manage customers, staff, and orders; assign and reassign deliveries; track payments and invoices; review analytics and audit history.",
  },
  {
    name: "Delivery Executive",
    description:
      "A mobile-first worklist: see today's assignments, start and navigate deliveries, capture OTP/photo/signature/GPS proof, and complete the handoff.",
  },
  {
    name: "Customer",
    description:
      "View order status and delivery progress, and access invoices for past orders.",
  },
  {
    name: "Super Admin",
    description:
      "Platform-level oversight across every tenant: suspend or reinstate businesses, manage platform users, and monitor system health.",
  },
];

const STEPS = [
  {
    step: "1",
    title: "Register your business",
    description: "Set up your business profile and sign in as the owner in under a minute.",
  },
  {
    step: "2",
    title: "Add customers and staff",
    description: "Build your customer book and bring on delivery executives with their own logins.",
  },
  {
    step: "3",
    title: "Create and assign orders",
    description: "Log an order, assign it to an available executive, and let the status machine take over.",
  },
  {
    step: "4",
    title: "Track to delivery and get paid",
    description: "Follow it live, confirm proof of delivery, and reconcile payment — cash or online.",
  },
];

function CheckIcon() {
  return (
    <svg
      className="h-5 w-5 shrink-0 text-foreground"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-card">
      <header className="sticky top-0 z-30 border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <span className="text-sm font-semibold tracking-tight text-foreground">
            DeliverFlow
          </span>
          <nav className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/register">
              <Button variant="primary" size="sm">
                Get started
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="neutral">Delivery operations, run right</Badge>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              Run your local business&rsquo;s deliveries like a real operation
            </h1>
            <p className="mt-4 text-lg text-pretty text-muted">
              DeliverFlow gives bakeries, pharmacies, restaurants, and other local businesses
              with their own delivery staff a single place to manage orders, assign delivery
              executives, track deliveries live, and collect verifiable proof of delivery —
              without duct-taping together spreadsheets and phone calls.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/register">
                <Button size="lg">Create your business account</Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg">
                  Log in
                </Button>
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted">
              Free to start. No credit card required.
            </p>
          </div>
        </section>

        {/* Problem framing */}
        <section className="border-y border-border bg-background">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid gap-8 md:grid-cols-2 md:gap-12">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                  Not a marketplace. Your business, your customers.
                </h2>
                <p className="mt-3 text-muted">
                  Local businesses with their own delivery staff don&rsquo;t need a marketplace
                  app that shares customers across competitors — they need software that helps
                  them run <em>their own</em> operation better. DeliverFlow is built exactly for
                  that: each business owns its customers, orders, and staff, completely isolated
                  from every other business on the platform.
                </p>
              </div>
              <ul className="flex flex-col gap-3">
                {[
                  "Every order state change is validated and recorded — no more “wait, who marked this delivered?”",
                  "Delivery executives capture real proof — OTP, signature, photo, GPS — not a verbal “yes, delivered.”",
                  "Owners see live status, payment collection, and staff performance in one dashboard.",
                  "Platform-level tenant isolation means one business can never see another's data.",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm text-foreground">
                    <CheckIcon />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Everything a real delivery operation needs
            </h2>
            <p className="mt-3 text-muted">
              Not a CRUD demo — the workflows a business actually runs on every day.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-lg border border-border bg-card p-5"
              >
                <h3 className="text-sm font-semibold text-foreground">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm text-muted">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="border-t border-border bg-background">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                From order to doorstep
              </h2>
            </div>
            <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((item) => (
                <div key={item.step}>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {item.step}
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-muted">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Roles */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Built for everyone in the operation
            </h2>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((role) => (
              <div key={role.name} className="rounded-lg border border-border p-5">
                <h3 className="text-sm font-semibold text-foreground">
                  {role.name}
                </h3>
                <p className="mt-2 text-sm text-muted">{role.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-border">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 px-4 py-16 text-center sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Ready to run your deliveries properly?
            </h2>
            <p className="max-w-md text-muted">
              Set up your business in minutes and start assigning orders today.
            </p>
            <Link href="/register">
              <Button size="lg" className="mt-2">
                Create your business account
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border px-4 py-8 text-center text-sm text-muted sm:px-6">
        DeliverFlow — delivery operations management for local businesses.
      </footer>
    </div>
  );
}
