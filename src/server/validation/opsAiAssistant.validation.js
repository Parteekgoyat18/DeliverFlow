import { z } from "zod";
import { ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import {
  listOrdersQuerySchema,
  assignDeliveryStaffSchema,
  aiCreateOrderInputSchema,
} from "@/server/validation/order.validation";
import {
  listCustomersQuerySchema,
} from "@/server/validation/customer.validation";
import { listDeliveryStaffQuerySchema } from "@/server/validation/deliveryStaff.validation";
import { analyticsQuerySchema } from "@/server/validation/analytics.validation";

const objectIdSchema = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");
const aiResultLimitSchema = z.coerce.number().int().min(1).max(20).default(10);

/**
 * Request body for the Business Owner/Manager ops assistant
 * (businesses/me/ai-assistant). `sessionId` identifies an in-flight Claude
 * Agent SDK conversation held in opsAiAssistant.service.js's in-memory turn
 * registry — absent on the very first message of a new conversation, then
 * echoed back by the client on every later call (including confirm/cancel,
 * where it's required to find the paused turn). Exactly one of `message` (a
 * normal chat turn) or `confirmAction` (resolving a paused mutating tool
 * call) must be present; opsAiAssistant.service.js's converseOpsAssistant
 * branches on which one arrived.
 */
export const opsAiAssistantRequestSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(200).optional(),
    message: z.string().trim().min(1, "Message is required").max(1000).optional(),
    confirmAction: z.enum(["confirm", "cancel"]).optional(),
  })
  .superRefine((data, ctx) => {
    const hasMessage = Boolean(data.message?.trim());
    const hasConfirm = Boolean(data.confirmAction);
    if (hasMessage === hasConfirm) {
      ctx.addIssue({
        code: "custom",
        message: "Provide exactly one of message or confirmAction",
      });
    }
    if (hasConfirm && !data.sessionId) {
      ctx.addIssue({
        code: "custom",
        message: "sessionId is required to confirm or cancel a pending action",
        path: ["sessionId"],
      });
    }
  });

/**
 * One Zod schema per AI tool, re-validating the model's raw tool_use.input
 * independently of the JSON schema sent to Claude — same rule
 * aiCreateOrderInputSchema already established for the customer assistant's
 * create_order tool. Built via .pick()/.extend() off the existing
 * human-driven-route schemas wherever the shape matches, rather than
 * redefining field-level rules (min/max, enums) a second time.
 */

// --- read tools ---

export const aiListOrdersInputSchema = listOrdersQuerySchema
  .pick({ status: true, search: true, dateFrom: true, dateTo: true, amountMin: true, amountMax: true })
  .extend({ limit: aiResultLimitSchema });

export const aiGetOrderInputSchema = z.object({ orderId: objectIdSchema });

export const aiListCustomersInputSchema = listCustomersQuerySchema
  .pick({ search: true })
  .extend({ limit: aiResultLimitSchema });

export const aiGetCustomerInputSchema = z.object({ customerId: objectIdSchema });

export const aiGetCustomerOrderHistoryInputSchema = z.object({
  customerId: objectIdSchema,
  limit: aiResultLimitSchema,
});

export const aiListDeliveryStaffInputSchema = listDeliveryStaffQuerySchema
  .pick({ search: true, status: true, availability: true })
  .extend({ limit: aiResultLimitSchema });

export const aiGetDeliveryStaffInputSchema = z.object({ deliveryStaffId: objectIdSchema });

export const aiGetDeliveryStaffPerformanceInputSchema = z.object({
  deliveryStaffId: objectIdSchema,
});

export const aiGetBusinessDashboardInputSchema = z.object({});

export const aiGetBusinessAnalyticsInputSchema = analyticsQuerySchema;

// --- mutating tools (require user confirmation before executing) ---

export const aiOpsCreateOrderInputSchema = aiCreateOrderInputSchema.extend({
  customerId: objectIdSchema,
});

export const aiAssignOrderInputSchema = assignDeliveryStaffSchema.extend({
  orderId: objectIdSchema,
});

// assign_order and cancel_order are separate tools, so update_order_status
// deliberately can't target ASSIGNED or CANCELLED — the model must call the
// more specific tool for those, which also lets the frontend key its
// "danger" confirmation styling off the tool name alone.
export const AI_UPDATABLE_STATUSES = ORDER_STATUS_VALUES.filter(
  (status) => status !== "ASSIGNED" && status !== "CANCELLED"
);

export const aiUpdateOrderStatusInputSchema = z.object({
  orderId: objectIdSchema,
  toStatus: z.enum(AI_UPDATABLE_STATUSES),
  note: z.string().trim().max(2000).optional(),
});

export const aiCancelOrderInputSchema = z.object({
  orderId: objectIdSchema,
  reason: z.string().trim().min(1).max(2000).optional(),
});
