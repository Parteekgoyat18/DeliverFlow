import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier";

const eslintConfig = defineConfig([
  ...nextVitals,
  eslintConfigPrettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Isolated build output for the integration/E2E test servers (see
    // TESTING.md) — same reason as .next/ above, just a different dir per
    // NEXT_TEST_DIST_DIR (next.config.mjs) so a test server can run
    // alongside a real `next dev`.
    ".next-test-*/**",
  ]),
]);

export default eslintConfig;
