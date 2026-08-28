import { getAnthropicClient, isAiConfigured } from "@/server/utils/anthropicClient";
import { env } from "@/server/config/env";
import { AppError } from "@/server/errors/AppError";
import { assertStaffPermission } from "@/server/services/business.service";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { ORDER_STATUS, ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { PAYMENT_METHOD_VALUES } from "@/server/constants/paymentMethod";
import { DELIVERY_STAFF_STATUS_VALUES } from "@/server/constants/deliveryStaffStatus";
import { AVAILABILITY_VALUES } from "@/server/constants/availability";
import { ANALYTICS_RANGE_VALUES } from "@/server/constants/analyticsRange";
import { listOrders, getOrder, createOrder } from "@/server/services/order.service";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import { assignDeliveryStaff } from "@/server/services/deliveryAssignment.service";
import {
  listCustomers,
  getCustomer,
  getCustomerOrderHistory,
} from "@/server/services/customer.service";
import {
  listDeliveryExecutives,
  getDeliveryExecutive,
  getDeliveryExecutivePerformanceMetrics,
} from "@/server/services/deliveryStaff.service";
import { getBusinessDashboard } from "@/server/services/dashboard.service";
import { getBusinessAnalytics } from "@/server/services/analytics.service";
import {
  aiListOrdersInputSchema,
  aiGetOrderInputSchema,
  aiListCustomersInputSchema,
  aiGetCustomerInputSchema,
  aiGetCustomerOrderHistoryInputSchema,
  aiListDeliveryStaffInputSchema,
  aiGetDeliveryStaffInputSchema,
  aiGetDeliveryStaffPerformanceInputSchema,
  aiGetBusinessDashboardInputSchema,
  aiGetBusinessAnalyticsInputSchema,
  aiOpsCreateOrderInputSchema,
  aiAssignOrderInputSchema,
  aiUpdateOrderStatusInputSchema,
  aiCancelOrderInputSchema,
  AI_UPDATABLE_STATUSES,
} from "@/server/validation/opsAiAssistant.validation";

// Same rationale as aiOrderAssistant.service.js's identical constants: a
// short-lived conversational call, bounded well under the route's own
// lifetime. MAX_TOOL_ITERATIONS is higher than the customer assistant's (3)
// because a realistic turn here often chains two read tools (resolve a name
// to an id, then look up that id) before reaching the tool that actually
// answers the question or pauses for confirmation.
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_TOOL_ITERATIONS = 6;
const HISTORY_MAX_BYTES = 60_000;

function buildSystemPrompt() {
  const today = new Date().toISOString().slice(0, 10);
  return `You are the DeliverFlow ops assistant for a Business Owner or Manager (never a customer) running a delivery-operations business. Today's date is ${today}.

You can look up orders, customers, delivery staff, and business metrics, and you can create orders, assign deliveries, change order status, and cancel orders — but ONLY through the tools provided, never by guessing.

Never invent an order id, customer id, or delivery-staff id. When the user refers to something by name or number (an order number like "#1024", a customer's name, a staff member's name), first call the matching list_* tool to resolve it to a real id, then use that id in the next tool call.

Every tool that changes data (create_order, assign_order, update_order_status, cancel_order) automatically pauses for the user's explicit confirmation before anything actually happens — you don't need to ask for confirmation in words yourself, just call the tool once you have everything you need.

Be concise and concrete: reference real order numbers, names, and amounts from tool results rather than vague summaries. If a lookup finds nothing or multiple ambiguous matches, say so plainly and ask the user to narrow it down rather than guessing which one they meant.

You only help with this business's delivery operations — orders, customers, delivery staff, and business metrics on DeliverFlow. If the user asks about anything else (general knowledge, other topics, coding help, or requests unrelated to this business), do not answer it. Very politely explain that you're not able to help with that here, and gently invite them to ask something about their orders, customers, delivery staff, or business performance instead.`;
}

/**
 * Read-only tools: executed automatically the moment the model calls them.
 * `run` translates the model's (already re-validated) input into the exact
 * query shape the wrapped service function expects, filling in every field
 * that function reads even when the AI-facing schema didn't expose it
 * (e.g. listOrders' pagination/sort/paymentStatus) — the AI tool surface is
 * intentionally narrower than the full human-driven query API.
 */
const READ_TOOLS = {
  list_orders: {
    inputSchema: aiListOrdersInputSchema,
    displayType: "orderList",
    run: (user, input) =>
      listOrders(user, {
        page: 1,
        limit: input.limit,
        search: input.search,
        status: input.status ?? "ALL",
        paymentStatus: "ALL",
        deliveryStaffId: undefined,
        amountMin: input.amountMin,
        amountMax: input.amountMax,
        dateFrom: input.dateFrom,
        dateTo: input.dateTo,
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
  },
  get_order: {
    inputSchema: aiGetOrderInputSchema,
    displayType: "orderDetail",
    run: (user, input) => getOrder(user, input.orderId),
  },
  list_customers: {
    inputSchema: aiListCustomersInputSchema,
    displayType: "customerList",
    run: (user, input) =>
      listCustomers(user, {
        page: 1,
        limit: input.limit,
        search: input.search,
        status: "ALL",
        dateFrom: undefined,
        dateTo: undefined,
        sortBy: "name",
        sortOrder: "asc",
      }),
  },
  get_customer: {
    inputSchema: aiGetCustomerInputSchema,
    displayType: "customerDetail",
    run: (user, input) => getCustomer(user, input.customerId),
  },
  get_customer_order_history: {
    inputSchema: aiGetCustomerOrderHistoryInputSchema,
    displayType: "customerOrderHistory",
    run: (user, input) =>
      getCustomerOrderHistory(user, input.customerId, { page: 1, limit: input.limit }),
  },
  list_delivery_staff: {
    inputSchema: aiListDeliveryStaffInputSchema,
    displayType: "staffList",
    run: (user, input) =>
      listDeliveryExecutives(user, {
        page: 1,
        limit: input.limit,
        search: input.search,
        status: input.status ?? "ALL",
        availability: input.availability ?? "ALL",
        dateFrom: undefined,
        dateTo: undefined,
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
  },
  get_delivery_staff: {
    inputSchema: aiGetDeliveryStaffInputSchema,
    displayType: "staffDetail",
    run: (user, input) => getDeliveryExecutive(user, input.deliveryStaffId),
  },
  get_delivery_staff_performance: {
    inputSchema: aiGetDeliveryStaffPerformanceInputSchema,
    displayType: "staffPerformance",
    run: (user, input) => getDeliveryExecutivePerformanceMetrics(user, input.deliveryStaffId),
  },
  get_business_dashboard: {
    inputSchema: aiGetBusinessDashboardInputSchema,
    displayType: "dashboard",
    run: (user) => getBusinessDashboard(user),
  },
  get_business_analytics: {
    inputSchema: aiGetBusinessAnalyticsInputSchema,
    displayType: "analytics",
    permission: STAFF_PERMISSION.VIEW_ANALYTICS,
    run: (user, input) => getBusinessAnalytics(user, input),
  },
};

/**
 * Mutating tools: never executed inline. When the model calls one, its
 * validated input is used only to build a human-readable preview (via
 * read-only calls) that's returned to the client as `pendingAction` — the
 * real `execute` only ever runs from converseOpsAssistant's confirm path,
 * after the user has explicitly approved it in the UI.
 */
const MUTATING_TOOLS = {
  create_order: {
    inputSchema: aiOpsCreateOrderInputSchema,
    permission: STAFF_PERMISSION.MANAGE_ORDERS,
    danger: false,
    resultDisplayType: "orderDetail",
    buildPreview: async (user, input) => {
      const customer = await getCustomer(user, input.customerId);
      const subtotal = input.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      );
      return {
        customerName: customer.name,
        items: input.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        subtotal,
        paymentMethod: input.paymentMethod,
        deliveryAddress: `${input.deliveryAddress.line1}, ${input.deliveryAddress.city}`,
      };
    },
    execute: (user, input, meta) => createOrder(user, input, meta),
  },
  assign_order: {
    inputSchema: aiAssignOrderInputSchema,
    permission: STAFF_PERMISSION.ASSIGN_DELIVERIES,
    danger: false,
    resultDisplayType: "orderDetail",
    buildPreview: async (user, input) => {
      const [order, staff] = await Promise.all([
        getOrder(user, input.orderId),
        getDeliveryExecutive(user, input.deliveryStaffId),
      ]);
      return {
        orderNumber: order.orderNumber,
        customerName: order.customer?.name ?? "Unknown customer",
        totalAmount: order.totalAmount,
        currentStatus: order.status,
        staffName: staff.name,
      };
    },
    execute: (user, input, meta) =>
      assignDeliveryStaff(user, input.orderId, input.deliveryStaffId, meta),
  },
  update_order_status: {
    inputSchema: aiUpdateOrderStatusInputSchema,
    permission: STAFF_PERMISSION.MANAGE_ORDERS,
    danger: false,
    resultDisplayType: "orderDetail",
    buildPreview: async (user, input) => {
      const order = await getOrder(user, input.orderId);
      return {
        orderNumber: order.orderNumber,
        customerName: order.customer?.name ?? "Unknown customer",
        totalAmount: order.totalAmount,
        currentStatus: order.status,
        toStatus: input.toStatus,
      };
    },
    execute: (user, input, meta) =>
      changeOrderStatus(user, input.orderId, { toStatus: input.toStatus, note: input.note }, meta),
  },
  cancel_order: {
    inputSchema: aiCancelOrderInputSchema,
    permission: STAFF_PERMISSION.MANAGE_ORDERS,
    danger: true,
    resultDisplayType: "orderDetail",
    buildPreview: async (user, input) => {
      const order = await getOrder(user, input.orderId);
      return {
        orderNumber: order.orderNumber,
        customerName: order.customer?.name ?? "Unknown customer",
        totalAmount: order.totalAmount,
        currentStatus: order.status,
        reason: input.reason ?? null,
      };
    },
    execute: (user, input, meta) =>
      changeOrderStatus(
        user,
        input.orderId,
        { toStatus: ORDER_STATUS.CANCELLED, note: input.reason },
        meta
      ),
  },
};

// Claude-facing tool declarations — deliberately looser than the Zod schemas
// above (no cross-field rules, minimal descriptions of business logic); the
// Zod schemas re-validate every tool_use.input independently before it's
// ever used, so this JSON schema only needs to guide the model, not enforce
// correctness.
const TOOLS = [
  {
    name: "list_orders",
    description:
      'List/search orders for this business, optionally filtered by status, a free-text search (order number or customer name/phone/email), amount range, or date range. Use this for "pending orders", "orders by status", "active deliveries" (status ASSIGNED/OUT_FOR_DELIVERY/ARRIVED/OTP_VERIFIED), "delayed deliveries" (status DELIVERY_ATTEMPTED), or finding an order by number or customer.',
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: [...ORDER_STATUS_VALUES, "ALL"] },
        search: { type: "string", description: "Order number (e.g. \"1024\") or customer name/phone/email." },
        amountMin: { type: "number" },
        amountMax: { type: "number" },
        dateFrom: { type: "string", description: "ISO date, inclusive." },
        dateTo: { type: "string", description: "ISO date, inclusive." },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Default 10." },
      },
    },
  },
  {
    name: "get_order",
    description:
      "Get full detail for one order by its internal id (resolve a name/order-number with list_orders first).",
    input_schema: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
    },
  },
  {
    name: "list_customers",
    description: "Search customers by name, phone, or email.",
    input_schema: {
      type: "object",
      properties: {
        search: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: "get_customer",
    description: "Get a customer's profile by their internal id.",
    input_schema: {
      type: "object",
      properties: { customerId: { type: "string" } },
      required: ["customerId"],
    },
  },
  {
    name: "get_customer_order_history",
    description: 'Get a customer\'s previous orders by their id. Use this for "show <name>\'s previous orders".',
    input_schema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["customerId"],
    },
  },
  {
    name: "list_delivery_staff",
    description: "Search delivery staff/executives by name, employee code, status, or availability.",
    input_schema: {
      type: "object",
      properties: {
        search: { type: "string" },
        status: { type: "string", enum: [...DELIVERY_STAFF_STATUS_VALUES, "ALL"] },
        availability: { type: "string", enum: [...AVAILABILITY_VALUES, "ALL"] },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: "get_delivery_staff",
    description: "Get a delivery staff member's profile by their internal id.",
    input_schema: {
      type: "object",
      properties: { deliveryStaffId: { type: "string" } },
      required: ["deliveryStaffId"],
    },
  },
  {
    name: "get_delivery_staff_performance",
    description:
      "Get one delivery staff member's performance stats (assigned, delivered, active, failed, cancelled, completion rate) by their id.",
    input_schema: {
      type: "object",
      properties: { deliveryStaffId: { type: "string" } },
      required: ["deliveryStaffId"],
    },
  },
  {
    name: "get_business_dashboard",
    description:
      'Get today\'s operational snapshot: today\'s revenue, pending/assigned/active/failed order counts, COD pending amount, and recent activity. Use this for "today\'s revenue" or a general status check.',
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_business_analytics",
    description:
      'Get analytics over a date range: order/revenue totals, delivery success rate, and per-delivery-staff performance sorted by most delivered (use this to find the top-performing delivery staff). Use this for "this month\'s revenue", "who is my top delivery boy", or "delivery success rate".',
    input_schema: {
      type: "object",
      properties: {
        range: { type: "string", enum: ANALYTICS_RANGE_VALUES, description: "Defaults to LAST_7_DAYS." },
        dateFrom: { type: "string", description: "ISO date, required only when range is CUSTOM." },
        dateTo: { type: "string", description: "ISO date, required only when range is CUSTOM." },
      },
    },
  },
  {
    name: "create_order",
    description:
      "Create a new order for an existing customer — resolve the customer's id with list_customers first. Pauses for the user's explicit confirmation before the order is actually created.",
    input_schema: {
      type: "object",
      properties: {
        customerId: { type: "string", description: "From list_customers." },
        deliveryAddress: {
          type: "object",
          properties: {
            line1: { type: "string" },
            line2: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            postalCode: { type: "string" },
            landmark: { type: "string" },
          },
          required: ["line1", "city"],
        },
        items: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              quantity: { type: "integer", minimum: 1 },
              unitPrice: { type: "number", minimum: 0 },
              notes: { type: "string" },
            },
            required: ["name", "quantity", "unitPrice"],
          },
        },
        paymentMethod: { type: "string", enum: PAYMENT_METHOD_VALUES },
        notes: { type: "string" },
      },
      required: ["customerId", "deliveryAddress", "items", "paymentMethod"],
    },
  },
  {
    name: "assign_order",
    description:
      "Assign (or reassign) an order to a delivery staff member — resolve both ids first via list_orders/list_delivery_staff. Pauses for confirmation.",
    input_schema: {
      type: "object",
      properties: { orderId: { type: "string" }, deliveryStaffId: { type: "string" } },
      required: ["orderId", "deliveryStaffId"],
    },
  },
  {
    name: "update_order_status",
    description:
      "Move an order to a new status (e.g. out for delivery, arrived, delivered). Do not use this to assign a staff member (use assign_order) or to cancel (use cancel_order). Pauses for confirmation.",
    input_schema: {
      type: "object",
      properties: {
        orderId: { type: "string" },
        toStatus: { type: "string", enum: AI_UPDATABLE_STATUSES },
        note: { type: "string" },
      },
      required: ["orderId", "toStatus"],
    },
  },
  {
    name: "cancel_order",
    description:
      "Cancel an order. Destructive and hard to reverse — always pauses for the user's explicit confirmation.",
    input_schema: {
      type: "object",
      properties: { orderId: { type: "string" }, reason: { type: "string" } },
      required: ["orderId"],
    },
  },
];

function toolErrorResult(toolUseId, message) {
  return {
    role: "user",
    content: [
      {
        type: "tool_result",
        tool_use_id: toolUseId,
        content: JSON.stringify({ error: message }),
        is_error: true,
      },
    ],
  };
}

/**
 * Executes one read tool immediately. Never throws — a validation failure, a
 * permission denial, or any thrown AppError all become a normal (isError)
 * tool_result the model can relay conversationally, same convention
 * aiOrderAssistant.service.js's executeCreateOrderTool established. Anything
 * that isn't an AppError is logged server-side and never leaked to the model
 * or the user, matching handleApiError.js's "log unexpected, never leak" rule.
 */
async function executeReadTool(user, toolDef, toolUse) {
  const parsed = toolDef.inputSchema.safeParse(toolUse.input ?? {});
  if (!parsed.success) {
    return {
      message: toolErrorResult(
        toolUse.id,
        "Those details weren't valid — please clarify and try again."
      ),
      display: null,
    };
  }

  try {
    if (toolDef.permission) {
      await assertStaffPermission(user, toolDef.permission);
    }
    const data = await toolDef.run(user, parsed.data);
    return {
      message: {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: toolUse.id, content: JSON.stringify(data) }],
      },
      display: { tool: toolUse.name, displayType: toolDef.displayType, data },
    };
  } catch (error) {
    const safeMessage =
      error instanceof AppError ? error.message : "Could not complete that request right now.";
    if (!(error instanceof AppError)) {
      console.error(`[opsAiAssistant.service] read tool "${toolUse.name}" failed`, error);
    }
    return { message: toolErrorResult(toolUse.id, safeMessage), display: null };
  }
}

/**
 * A mutating tool was just called for the first time this turn: validate its
 * input and build a preview, but never execute it here. Returns
 * `{pause:true, pendingAction}` on success (the caller stops the loop and
 * hands this to the client), or `{pause:false, toolResultMessage}` if the
 * input was invalid or the preview lookup itself failed — both of those are
 * ordinary tool errors the model should see and can recover from, not
 * something worth pausing for.
 */
async function tryPauseForConfirmation(user, toolUse, toolDef) {
  const parsed = toolDef.inputSchema.safeParse(toolUse.input ?? {});
  if (!parsed.success) {
    return {
      pause: false,
      toolResultMessage: toolErrorResult(
        toolUse.id,
        "Those details weren't complete or valid — please clarify and try again."
      ),
    };
  }

  try {
    const preview = await toolDef.buildPreview(user, parsed.data);
    return {
      pause: true,
      pendingAction: {
        tool: toolUse.name,
        danger: Boolean(toolDef.danger),
        input: parsed.data,
        preview,
      },
    };
  } catch (error) {
    const safeMessage =
      error instanceof AppError ? error.message : "Could not prepare that action right now.";
    if (!(error instanceof AppError)) {
      console.error(`[opsAiAssistant.service] preview for "${toolUse.name}" failed`, error);
    }
    return { pause: false, toolResultMessage: toolErrorResult(toolUse.id, safeMessage) };
  }
}

function findTrailingToolUse(messages) {
  const lastMessage = messages[messages.length - 1];
  if (!lastMessage || lastMessage.role !== "assistant" || !Array.isArray(lastMessage.content)) {
    return null;
  }
  return lastMessage.content.find((block) => block?.type === "tool_use") ?? null;
}

/**
 * Resolves the pending mutating tool_use sitting at the end of `messages`
 * (the only source of truth for what runs — never a client-supplied params
 * object) into a real tool_result: "cancel" always succeeds with a
 * non-error result, "confirm" re-validates the input one more time,
 * re-asserts the tool's permission, and only then actually calls the real
 * service function. Trusting the history's own tool_use here (rather than
 * anything else the client might send) is safe even against a tampered
 * resend because the wrapped service functions independently re-check
 * tenant/permission/business-rules against live DB state regardless of what
 * the resent history claims — see changeOrderStatus's transition table and
 * assignDeliveryStaff's staff-must-be-ACTIVE check.
 */
async function settlePendingAction(user, toolUse, toolDef, confirmAction, meta, toolCalls) {
  const parsed = toolDef.inputSchema.safeParse(toolUse.input ?? {});
  if (!parsed.success) {
    return toolErrorResult(toolUse.id, "That action is no longer valid — please ask again.");
  }

  if (confirmAction === "cancel") {
    return {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: toolUse.id, content: JSON.stringify({ cancelled: true }) },
      ],
    };
  }

  try {
    if (toolDef.permission) {
      await assertStaffPermission(user, toolDef.permission);
    }
    const result = await toolDef.execute(user, parsed.data, meta);
    toolCalls.push({ tool: toolUse.name, displayType: toolDef.resultDisplayType, data: result });
    return {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: toolUse.id, content: JSON.stringify(result) }],
    };
  } catch (error) {
    const safeMessage =
      error instanceof AppError ? error.message : "Could not complete that action right now.";
    if (!(error instanceof AppError)) {
      console.error(`[opsAiAssistant.service] execute "${toolUse.name}" failed`, error);
    }
    return toolErrorResult(toolUse.id, safeMessage);
  }
}

/**
 * The bounded Claude tool-calling loop, shared by both a fresh user message
 * and a just-resolved confirm/cancel — both simply push one more message
 * onto `messages` before calling this. Read tools execute inline and the
 * loop continues; the first mutating tool call in a turn stops the loop and
 * returns a pendingAction instead of executing. Never throws — every
 * failure resolves to a plain reply string, mirroring
 * aiOrderAssistant.service.js's converseOrderAssistant.
 */
async function runLoop(user, messages, toolCalls) {
  try {
    const client = getAnthropicClient();

    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
      const response = await client.messages.create(
        {
          model: env.ANTHROPIC_MODEL,
          max_tokens: 1024,
          system: buildSystemPrompt(),
          tools: TOOLS,
          messages,
          output_config: { effort: "medium" },
        },
        { timeout: REQUEST_TIMEOUT_MS }
      );

      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "refusal") {
        return {
          reply: "Sorry, I can't help with that — could you rephrase your request?",
          pendingAction: null,
          toolCalls,
          history: messages,
        };
      }

      if (response.stop_reason !== "tool_use") {
        const textBlock = response.content.find((block) => block.type === "text");
        return {
          reply: textBlock?.text ?? "Sorry, I didn't catch that — could you try again?",
          pendingAction: null,
          toolCalls,
          history: messages,
        };
      }

      const toolUse = response.content.find((block) => block.type === "tool_use");
      if (!toolUse) {
        return {
          reply: "Sorry, something went wrong on my end — could you try that again?",
          pendingAction: null,
          toolCalls,
          history: messages,
        };
      }

      const mutatingDef = MUTATING_TOOLS[toolUse.name];
      if (mutatingDef) {
        const pending = await tryPauseForConfirmation(user, toolUse, mutatingDef);
        if (pending.pause) {
          const textBlock = response.content.find((block) => block.type === "text");
          return {
            reply: textBlock?.text ?? null,
            pendingAction: pending.pendingAction,
            toolCalls,
            history: messages,
          };
        }
        messages.push(pending.toolResultMessage);
        continue;
      }

      const readDef = READ_TOOLS[toolUse.name];
      const { message: resultMessage, display } = readDef
        ? await executeReadTool(user, readDef, toolUse)
        : { message: toolErrorResult(toolUse.id, "Unknown tool"), display: null };
      messages.push(resultMessage);
      if (display) toolCalls.push(display);
    }

    return {
      reply: "Let's continue this in a moment — please try sending your last message again.",
      pendingAction: null,
      toolCalls,
      history: messages,
    };
  } catch (error) {
    console.error("[opsAiAssistant.service] converseOpsAssistant failed", error);
    return {
      reply: "I'm having trouble reaching the AI assistant right now — please try again shortly.",
      pendingAction: null,
      toolCalls,
      history: messages,
    };
  }
}

/**
 * Multi-turn conversational ops assistant for Business Owner/Manager users.
 * Stateless like the customer assistant (aiOrderAssistant.service.js) — the
 * caller resends the full raw Anthropic `history` every turn. Exactly one of
 * `message` (a normal chat turn) or `confirmAction` ("confirm"/"cancel", for
 * a mutating tool call the previous turn paused on) is expected; the route's
 * opsAiAssistantRequestSchema already enforces that. Never throws.
 */
export async function converseOpsAssistant(user, { history, message, confirmAction }, meta) {
  if (!isAiConfigured()) {
    return {
      reply:
        "The AI ops assistant isn't set up for this business yet — please use the dashboard directly for now.",
      pendingAction: null,
      toolCalls: [],
      history,
    };
  }

  if (JSON.stringify(history).length > HISTORY_MAX_BYTES) {
    return {
      reply: "This conversation has gotten quite long — please start a new chat.",
      pendingAction: null,
      toolCalls: [],
      history: [],
    };
  }

  const messages = [...history];
  const toolCalls = [];

  if (confirmAction) {
    const toolUse = findTrailingToolUse(messages);
    const toolDef = toolUse ? MUTATING_TOOLS[toolUse.name] : null;
    if (!toolUse || !toolDef) {
      return {
        reply: "There's nothing pending to confirm — what would you like to do?",
        pendingAction: null,
        toolCalls,
        history: messages,
      };
    }
    const settled = await settlePendingAction(user, toolUse, toolDef, confirmAction, meta, toolCalls);
    messages.push(settled);
  } else {
    messages.push({ role: "user", content: message });
  }

  return runLoop(user, messages, toolCalls);
}
