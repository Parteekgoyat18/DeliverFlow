import { applyEnvFile } from "./envFile.js";

// Must run (and finish) before any test file's own top-level imports are
// evaluated — those imports pull in `@/server/config/env.js`, which
// validates `process.env` once at module-load time and throws if anything
// required is missing. Vitest guarantees setupFiles finish loading before
// the test file module itself is imported, which is what makes this safe.
applyEnvFile("unit-env");
