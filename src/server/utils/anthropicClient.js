import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/server/config/env";

let client = null;

export function isAiConfigured() {
  return Boolean(env.ANTHROPIC_API_KEY);
}

/**
 * Lazily constructs the Anthropic client so an unset ANTHROPIC_API_KEY never
 * crashes app boot (env.js leaves it optional) — callers must check
 * isAiConfigured() first, same "optional external integration" pattern as
 * storage.service.js (Cloudinary) and utils/razorpay.js.
 */
export function getAnthropicClient() {
  if (!client) {
    client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return client;
}
