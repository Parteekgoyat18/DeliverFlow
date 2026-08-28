import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

// Unit project: real Mongoose models/services against a throwaway in-memory
// MongoDB (see tests/setup/globalSetup.unit.js) — no HTTP layer, no browser.
// See TESTING.md for the full strategy this config is part of.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.js"],
    globalSetup: ["./tests/setup/globalSetup.unit.js"],
    setupFiles: ["./tests/setup/setupFile.unit.js"],
    hookTimeout: 30000,
    testTimeout: 20000,
    // Single shared Mongoose connection + one in-memory Mongo instance for
    // the whole run — simpler to reason about than parallel workers racing
    // on the same database, and this suite is fast enough that it doesn't
    // need the concurrency.
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
  },
});
