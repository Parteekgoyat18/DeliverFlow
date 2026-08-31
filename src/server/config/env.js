import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.url(),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  // Per-process connection pool cap (db.js) — see .env.example for why this
  // matters more on serverless (many concurrent function instances, each
  // with its own pool) than on a long-lived server.
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().min(1).max(500).default(10),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  COOKIE_DOMAIN: z.string().optional(),
  CSRF_SECRET: z.string().min(32, "CSRF_SECRET must be at least 32 characters"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  // Proof-of-delivery photo/signature storage. Unset in local dev today —
  // storage.service.js falls back to a local-disk driver when this is
  // missing, so the app boots and the feature is testable without it.
  CLOUDINARY_URL: z.string().optional(),
  // Razorpay (online payments). All optional — unset in local dev until a
  // real test-mode account exists; utils/razorpay.js throws a clear
  // ConflictError at call time rather than crashing app boot, same pattern
  // as Cloudinary above. RAZORPAY_WEBHOOK_SECRET is separate from
  // KEY_SECRET (a different HMAC secret Razorpay issues specifically for
  // webhook signing) — required only for the webhook route to accept events.
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  // AI-assisted complaint classification (Phase 7). Optional — unset in local
  // dev falls back gracefully to "AI unavailable" (complaintClassifier.service.js),
  // same non-fatal-missing-config pattern as Cloudinary/Razorpay above, so the
  // core complaint-logging flow keeps working without a key.
  ANTHROPIC_API_KEY: z.string().optional(),
  // Claude subscription OAuth token (e.g. from `claude setup-token`) — the
  // Ops Assistant's Agent SDK engine (opsAiAssistant.service.js) accepts
  // this as an alternative to ANTHROPIC_API_KEY, since it runs through the
  // real Claude Code harness rather than raw Messages API calls. NOT read
  // by anthropicClient.js — that raw-API path 429s on OAuth tokens even
  // when they authenticate, so isAiConfigured() there stays API-key-only.
  ANTHROPIC_AUTH_TOKEN: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5"),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  return parsed.data;
}

export const env = loadEnv();
