// Fixed, obviously-fake secrets — never real credentials. Each test run gets
// its own throwaway in-memory MongoDB (see globalSetup.*.js), so there is no
// value in randomizing these; a stable, readable value makes failures easier
// to debug. BCRYPT_SALT_ROUNDS is set to the schema's minimum (10, see
// server/config/env.js) purely for test speed — hundreds of hash calls across
// the suite would otherwise dominate the run time.
export function buildTestEnv(overrides = {}) {
  return {
    NODE_ENV: "test",
    NEXT_PUBLIC_APP_URL: "http://localhost:3399",
    JWT_ACCESS_SECRET: "vitest-access-secret-do-not-use-in-real-envs-000000",
    JWT_REFRESH_SECRET: "vitest-refresh-secret-do-not-use-in-real-envs-00000",
    JWT_ACCESS_EXPIRES_IN: "15m",
    JWT_REFRESH_EXPIRES_IN: "30d",
    BCRYPT_SALT_ROUNDS: "10",
    CSRF_SECRET: "vitest-csrf-secret-do-not-use-in-real-envs-0000000000",
    LOG_LEVEL: "error",
    // Dummy Razorpay credentials — only enable pure-crypto paths (checkout
    // signature verification, webhook HMAC verification) that never call the
    // real Razorpay API. Nothing in the test suite calls
    // createRazorpayOrder/fetchRazorpayPayment (those need a live gateway).
    RAZORPAY_KEY_ID: "rzp_test_dummy_key_id",
    RAZORPAY_KEY_SECRET: "dummy_test_key_secret_never_real",
    RAZORPAY_WEBHOOK_SECRET: "dummy_test_webhook_secret_never_real",
    // Explicitly blank (not just omitted) so a developer's own .env.local
    // ANTHROPIC_API_KEY — set for manual testing of the AI order assistant —
    // can never leak into the spawned test server: Next's env loader won't
    // overwrite a process.env key that already exists, even an empty one.
    // Without this, the suite could start silently calling the real
    // Anthropic API (cost, network flakiness) depending on the machine it
    // runs on. isAiConfigured() (anthropicClient.js) treats "" as unset.
    ANTHROPIC_API_KEY: "",
    ...overrides,
  };
}
