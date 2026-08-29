/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't advertise the framework on every response.
  poweredByHeader: false,
  // Hide the dev-mode route indicator (bottom-left "N" button).
  devIndicators: false,
  // Produces .next/standalone (app + only the node_modules it actually
  // needs) so the Dockerfile can ship a minimal runtime image instead of
  // copying the whole node_modules tree. Skipped on Vercel (VERCEL=1 is set
  // automatically in every Vercel build) — its own adapter traces and
  // packages functions itself, and "standalone" output there breaks that
  // (ENOENT on .next/next-server.js.nft.json).
  output: process.env.VERCEL ? undefined : "standalone",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // camera/microphone are unused (photo capture uses a native
          // <input type="file" capture> file picker, never getUserMedia) —
          // safe to disable outright. geolocation must stay allowed for
          // same-origin: GPS proof-of-delivery capture and live tracking
          // (navigator.geolocation) depend on it — disabling it would break
          // those features.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          // Only honored by browsers over HTTPS — a no-op on local HTTP.
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ],
      },
    ];
  },
  // Turbopack's persistent dev cache (.next/dev/cache/turbopack) is a
  // Rust-side LSM store. OneDrive syncs/locks files mid-write inside this
  // synced project folder and renames them into conflict copies
  // (e.g. "00000001-Parteek.sst"), which corrupts the store and crashes
  // `next dev` with "Failed to open database". Disable it until the
  // project lives outside a OneDrive-synced path.
  experimental: {
    turbopackFileSystemCacheForDev: false,
  },
  // Next's dev-server singleton lock lives at `<distDir>/lock` — with the
  // default `.next`, the integration/E2E test harness's own `next dev`
  // instance (tests/setup/globalSetup.integration.js, playwright.config.js)
  // would refuse to start whenever a real `next dev` is already running for
  // manual testing, and vice versa. Opt-in only: unset in every normal
  // dev/build/start invocation, so this changes nothing outside test runs.
  ...(process.env.NEXT_TEST_DIST_DIR ? { distDir: process.env.NEXT_TEST_DIST_DIR } : {}),
};

export default nextConfig;
