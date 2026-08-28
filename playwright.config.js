import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL } from "./tests/e2e/globalSetup.js";

// See TESTING.md for the full strategy. Same isolated in-memory-MongoDB +
// throwaway `next dev` pattern as the Vitest integration/security suites
// (tests/e2e/globalSetup.js), driven through a real browser instead of raw
// fetch — never touches deliverflow_dev/prod, never runs alongside (or
// interferes with) a real `next dev` the user has open.
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  expect: { timeout: 10000 },
  // One shared server + one shared database for the whole run — tests build
  // their own uniquely-named fixtures, so this stays deterministic without
  // needing per-test server/DB isolation. Kept sequential (not parallel)
  // since the golden-path spec is a single long, stateful story.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/globalSetup.js",
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
