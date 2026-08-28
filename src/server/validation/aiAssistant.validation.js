import { z } from "zod";

/**
 * history is the raw Anthropic messages array the client got back from its
 * previous call and is resending verbatim (aiOrderAssistant.service.js) —
 * an opaque blob the client only ever round-trips, never constructs, so
 * deep-validating Anthropic's content-block shapes here wouldn't catch
 * anything a malicious client couldn't also fake with a well-formed shape.
 * Only the array length is bounded here; the total serialized size is
 * checked in the service, where the byte count is actually meaningful.
 */
export const aiAssistantRequestSchema = z.object({
  history: z.array(z.any()).max(40).default([]),
  message: z.string().trim().min(1, "Message is required").max(1000),
});
