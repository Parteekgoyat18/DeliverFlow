import { defineConfig } from "vitest/config";

// Integration + security projects: real HTTP requests (native fetch) against
// a real `next dev` server (tests/setup/globalSetup.integration.js) backed
// by a throwaway in-memory MongoDB — no mocks, no direct DB access from test
// files (except the security suite peeking at low-level things a real
// attacker could also influence, e.g. minting a signed webhook payload).
// See TESTING.md for the full strategy.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.js", "tests/security/**/*.test.js"],
    globalSetup: ["./tests/setup/globalSetup.integration.js"],
    setupFiles: ["./tests/setup/setupFile.integration.js"],
    hookTimeout: 120000,
    // `next dev` compiles each route on-demand the first time it's hit, so a
    // test that's the first to touch several new routes in one flow (e.g.
    // the full delivery-workflow happy path) can be genuinely slow — this is
    // dev-mode compile cost, not applicaton latency.
    testTimeout: 60000,
    // One shared `next dev` server + one in-memory Mongo for the whole run —
    // starting a fresh server per test file would dwarf the tests themselves
    // in cost. Each test builds its own uniquely-named business/user
    // fixtures (see helpers/scenarios.js), so sequential-but-shared is safe.
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
  },
});
