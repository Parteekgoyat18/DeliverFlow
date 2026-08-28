import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { handleRazorpayWebhook } from "@/server/services/payment.service";

/**
 * Public route — Razorpay calls this server-to-server with no session
 * cookie, so it deliberately does not go through withAuth/withRole (there is
 * no user to authenticate). Tenant scoping instead comes from the gateway
 * order's `notes` (set by us at initiation time) — see payment.service.js's
 * handleRazorpayWebhook.
 *
 * Reads the body with `request.text()`, not `request.json()`, because
 * Razorpay's signature is computed over the exact raw bytes sent — Route
 * Handlers need no special config for this (Next.js docs: Route Handlers
 * "Webhooks" example), unlike the Pages Router's `bodyParser: false`.
 *
 * Always returns 200 for a validly-signed, successfully-processed (or
 * duplicate/no-op) event so Razorpay's retry schedule doesn't keep hammering
 * this endpoint; a bad signature is the one case that returns non-2xx.
 */
export const POST = asyncHandler(async (request) => {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  const result = await handleRazorpayWebhook(rawBody, signature);
  return successResponse(result);
});
