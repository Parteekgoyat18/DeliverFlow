import { createHmac, timingSafeEqual } from "crypto";
import { env } from "@/server/config/env";
import { ConflictError } from "@/server/errors/AppError";

/**
 * Thin Razorpay REST client — plain `fetch` + Basic Auth + HMAC-SHA256,
 * not the `razorpay` npm SDK. The SDK would only save wrapping two REST
 * calls and a signature check, which `crypto` already does elsewhere in
 * this codebase (storage.service.js's HMAC-signed local asset URLs) —
 * adding a dependency for that isn't justified (PROGRESS.md's "new
 * libraries beyond the stack spec" bar).
 *
 * Two independent secrets are involved, both from Razorpay, both never
 * exposed to the client: RAZORPAY_KEY_SECRET (Basic Auth + checkout
 * signature verification) and RAZORPAY_WEBHOOK_SECRET (webhook signature
 * verification, issued separately when a webhook endpoint is configured in
 * the Razorpay dashboard). RAZORPAY_KEY_ID is the one value that *is* sent
 * to the client — it's a publishable identifier, not a secret, required by
 * Razorpay's Checkout.js to open the payment modal.
 */

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export function isRazorpayConfigured() {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

function assertConfigured() {
  if (!isRazorpayConfigured()) {
    throw new ConflictError(
      "Online payments are not configured for this environment",
      "PAYMENT_GATEWAY_NOT_CONFIGURED"
    );
  }
}

function authHeader() {
  const token = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString(
    "base64"
  );
  return `Basic ${token}`;
}

export function getRazorpayPublicKeyId() {
  assertConfigured();
  return env.RAZORPAY_KEY_ID;
}

/**
 * Creates a Razorpay Order — the gateway-side counterpart to our own Order,
 * required before Checkout can open (payment initiation). `payment_capture:
 * 1` auto-captures on authorization so a successful checkout is immediately
 * a settled payment, not a separate manual-capture step this app would
 * otherwise have to implement.
 */
export async function createRazorpayOrder({ amount, currency = "INR", receipt, notes }) {
  assertConfigured();
  let response;
  try {
    response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(amount * 100), // Razorpay amounts are integer paise
        currency,
        receipt,
        notes,
        payment_capture: 1,
      }),
    });
  } catch {
    throw new ConflictError(
      "Could not reach the payment gateway — please try again",
      "PAYMENT_GATEWAY_UNREACHABLE"
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) {
    throw new ConflictError(
      data?.error?.description || "Failed to create the payment order with the gateway",
      "PAYMENT_GATEWAY_ERROR"
    );
  }
  return data;
}

/**
 * Fetches a payment's live status directly from Razorpay — used as a second
 * check alongside signature verification (verifyCheckoutSignature) so a
 * verified checkout callback is confirmed actually `captured`, for the
 * expected amount, not just cryptographically well-formed.
 */
export async function fetchRazorpayPayment(gatewayPaymentId) {
  assertConfigured();
  let response;
  try {
    response = await fetch(`${RAZORPAY_API_BASE}/payments/${gatewayPaymentId}`, {
      headers: { Authorization: authHeader() },
    });
  } catch {
    throw new ConflictError(
      "Could not reach the payment gateway — please try again",
      "PAYMENT_GATEWAY_UNREACHABLE"
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) {
    throw new ConflictError(
      data?.error?.description || "Failed to fetch payment details from the gateway",
      "PAYMENT_GATEWAY_ERROR"
    );
  }
  return data;
}

function hmacHex(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function safeHexEqual(expectedHex, providedHex) {
  if (typeof providedHex !== "string" || providedHex.length === 0) return false;
  let provided;
  try {
    provided = Buffer.from(providedHex, "hex");
  } catch {
    return false;
  }
  const expected = Buffer.from(expectedHex, "hex");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/**
 * Razorpay's official server-side verification for the Checkout success
 * callback: `HMAC_SHA256(order_id + "|" + payment_id, key_secret)`. Only
 * Razorpay's servers hold `key_secret` alongside us, so a frontend payload
 * can claim success all it wants — it can never reproduce this signature
 * without the secret. This is the cryptographic backbone of "do not trust
 * payment success information sent directly from the frontend": the
 * frontend's role is only to relay what Razorpay's own servers signed.
 */
export function verifyCheckoutSignature({ gatewayOrderId, gatewayPaymentId, signature }) {
  assertConfigured();
  const expected = hmacHex(
    `${gatewayOrderId}|${gatewayPaymentId}`,
    env.RAZORPAY_KEY_SECRET
  );
  return safeHexEqual(expected, signature);
}

/**
 * Verifies a Razorpay webhook delivery against the *raw* request body — the
 * signature is computed over the exact bytes Razorpay sent, so this must run
 * before any JSON.parse (a re-serialized/reformatted body would produce a
 * different HMAC even with identical field values).
 */
export function verifyWebhookSignature(rawBody, signature) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) return false;
  const expected = hmacHex(rawBody, env.RAZORPAY_WEBHOOK_SECRET);
  return safeHexEqual(expected, signature);
}
