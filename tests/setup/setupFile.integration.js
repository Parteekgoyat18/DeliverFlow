import { applyEnvFile } from "./envFile.js";

// Exposes BASE_URL (and the rest of the test env, for any test that mints
// its own signed JWT/HMAC payloads) to every integration/security test file.
applyEnvFile("integration-env");
