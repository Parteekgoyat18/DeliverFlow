import { z } from "zod";
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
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

/**
 * Ops Assistant, powered by @anthropic-ai/claude-agent-sdk (the Claude Code
 * harness) instead of a raw @anthropic-ai/sdk messages loop — this is a
 * deliberate, separate choice from aiOrderAssistant.service.js and
 * complaintClassifier.service.js (still raw Messages API via
 * utils/anthropicClient.js). Why: this business's ANTHROPIC_AUTH_TOKEN is a
 * Claude Code setup-token — it authenticates fine but the raw Messages API
 * 429s on it immediately, while it works normally through the real Claude
 * Code binary the Agent SDK spawns. Consequences worth knowing:
 *
 *  - Each turn spawns a native Claude Code subprocess. Requires a
 *    long-lived Node process (`next start` / `next dev`) — will NOT work on
 *    Vercel serverless functions.
 *  - `activeTurns` below is an in-memory Map, one per Node process. A
 *    paused confirmation does not survive a server restart, and this
 *    doesn't work across multiple horizontally-scaled instances. Accepted
 *    tradeoff for now — flagged clearly rather than silently broken later.
 *  - Conversation history itself is NOT held here — the Agent SDK persists
 *    each session's transcript to disk (~/.claude/projects/...) and we
 *    resume it by id, so a plain follow-up message survives a restart even
 *    though a paused confirmation does not.
 */

const SERVER_NAME = "ops";
const MAX_TOOL_ITERATIONS = 6;
const TURN_WAIT_TIMEOUT_MS = 45_000;
const PENDING_TURN_TTL_MS = 10 * 60 * 1000;

// Every built-in Claude Code tool, explicitly denied — this is a business
// chatbot answering questions through our own tools, never a filesystem/
// shell agent. Belt-and-suspenders: omitting these from allowedTools
// already fails them closed (permissionMode 'default' + no canUseTool
// callback denies anything not explicitly allowed), and denyAnythingNotOurs
// below is the real hard gate — this list just makes the intent explicit.
// The second group (Artifact..Workflow) isn't a documented Claude Code
// built-in list at all — it's an org/workspace-level tool set observed
// empirically on this OAuth token's account, unaffected by settingSources.
const DISALLOWED_BUILTIN_TOOLS = [
  "Read",
  "Write",
  "Edit",
  "Glob",
  "Grep",
  "Bash",
  "WebSearch",
  "WebFetch",
  "ToolSearch",
  "Agent",
  "Skill",
  "AskUserQuestion",
  "TaskCreate",
  "TaskUpdate",
  "Artifact",
  "CronCreate",
  "CronDelete",
  "CronList",
  "DesignSync",
  "EnterPlanMode",
  "EnterWorktree",
  "ExitPlanMode",
  "ExitWorktree",
  "ListAgents",
  "Monitor",
  "NotebookEdit",
  "PushNotification",
  "ReportFindings",
  "ScheduleWakeup",
  "SendMessage",
  "TaskOutput",
  "TaskStop",
  "Workflow",
];

function isAgentSdkConfigured() {
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
}

function buildSystemPrompt() {
  const today = new Date().toISOString().slice(0, 10);
  return `You are the DeliverFlow ops assistant for a Business Owner or Manager (never a customer) running a delivery-operations business. Today's date is ${today}.

You can look up orders, customers, delivery staff, and business metrics, and you can create orders, assign deliveries, change order status, and cancel orders — but ONLY through the tools provided, never by guessing.

Never invent an order id, customer id, or delivery-staff id. When the user refers to something by name or number (an order number like "#1024", a customer's name, a staff member's name), first call the matching list_* tool to resolve it to a real id, then use that id in the next tool call.

Every tool that changes data (create_order, assign_order, update_order_status, cancel_order) automatically pauses for the user's explicit confirmation before anything actually happens — you don't need to ask for confirmation in words yourself, just call the tool once you have everything you need.

Be concise and concrete: reference real order numbers, names, and amounts from tool results rather than vague summaries. If a lookup finds nothing or multiple ambiguous matches, say so plainly and ask the user to narrow it down rather than guessing which one they meant.

You're rendered in a narrow chat bubble (not a document viewer): short paragraphs, **bold** for key numbers or labels, and short "- " bullet lists are fine, but never use markdown tables or headings (#) — they don't fit and won't render.

You only help with this business's delivery operations — orders, customers, delivery staff, and business metrics on DeliverFlow. If the user asks about anything else (general knowledge, other topics, coding help, or requests unrelated to this business), do not answer it. Very politely explain that you're not able to help with that here, and gently invite them to ask something about their orders, customers, delivery staff, or business performance instead.`;
}

/**
 * z.coerce.date() (used by listOrdersQuerySchema/analyticsQuerySchema's
 * dateFrom/dateTo, which aiListOrdersInputSchema/aiGetBusinessAnalyticsInputSchema
 * pick up as-is) cannot be represented in JSON Schema at all — confirmed
 * empirically: z.toJSONSchema() throws "Date cannot be represented in JSON
 * Schema" on it, and when that happens inside the MCP server's tools/list
 * handler for even ONE tool, the whole server comes back with an empty
 * tool list (every tool silently vanishes, not just the offending one).
 * Fix: give the SDK a JSON-schema-safe override (a plain ISO date string)
 * for just these two fields' *advertised* shape, while buildReadTool still
 * re-validates with the real inputSchema (z.coerce.date() included) so the
 * wrapped service functions keep receiving real Date objects — same
 * split the old hand-written JSON-schema TOOLS array already had between
 * what Claude sees and what actually gets parsed.
 */
const DATE_RANGE_MCP_OVERRIDE = {
  dateFrom: z.iso.date().optional().describe("ISO date, inclusive."),
  dateTo: z.iso.date().optional().describe("ISO date, inclusive."),
};

/**
 * Read-only tool definitions: `run` translates the model's (already
 * re-validated) input into the exact query shape the wrapped service
 * function expects, filling in every field that function reads even when
 * the AI-facing schema didn't expose it (e.g. listOrders' pagination/sort/
 * paymentStatus) — the AI tool surface is intentionally narrower than the
 * full human-driven query API. `description` is deliberately specific
 * prompt-engineering (exact phrases like "pending orders" / "top delivery
 * boy") — keep it in sync with README/support scripts, not just the code.
 * `mcpShape`, when present, is what's actually advertised to Claude via
 * tool() instead of inputSchema.shape — see DATE_RANGE_MCP_OVERRIDE above.
 */
const READ_TOOLS = {
  list_orders: {
    description:
      'List/search orders for this business, optionally filtered by status, a free-text search (order number or customer name/phone/email), amount range, or date range. Use this for "pending orders", "orders by status", "active deliveries" (status ASSIGNED/OUT_FOR_DELIVERY/ARRIVED/OTP_VERIFIED), "delayed deliveries" (status DELIVERY_ATTEMPTED), or finding an order by number or customer.',
    inputSchema: aiListOrdersInputSchema,
    mcpShape: { ...aiListOrdersInputSchema.shape, ...DATE_RANGE_MCP_OVERRIDE },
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
    description:
      "Get full detail for one order by its internal id (resolve a name/order-number with list_orders first).",
    inputSchema: aiGetOrderInputSchema,
    displayType: "orderDetail",
    run: (user, input) => getOrder(user, input.orderId),
  },
  list_customers: {
    description: "Search customers by name, phone, or email.",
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
    description: "Get a customer's profile by their internal id.",
    inputSchema: aiGetCustomerInputSchema,
    displayType: "customerDetail",
    run: (user, input) => getCustomer(user, input.customerId),
  },
  get_customer_order_history: {
    description: 'Get a customer\'s previous orders by their id. Use this for "show <name>\'s previous orders".',
    inputSchema: aiGetCustomerOrderHistoryInputSchema,
    displayType: "customerOrderHistory",
    run: (user, input) =>
      getCustomerOrderHistory(user, input.customerId, { page: 1, limit: input.limit }),
  },
  list_delivery_staff: {
    description: "Search delivery staff/executives by name, employee code, status, or availability.",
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
    description: "Get a delivery staff member's profile by their internal id.",
    inputSchema: aiGetDeliveryStaffInputSchema,
    displayType: "staffDetail",
    run: (user, input) => getDeliveryExecutive(user, input.deliveryStaffId),
  },
  get_delivery_staff_performance: {
    description:
      "Get one delivery staff member's performance stats (assigned, delivered, active, failed, cancelled, completion rate) by their id.",
    inputSchema: aiGetDeliveryStaffPerformanceInputSchema,
    displayType: "staffPerformance",
    run: (user, input) => getDeliveryExecutivePerformanceMetrics(user, input.deliveryStaffId),
  },
  get_business_dashboard: {
    description:
      'Get today\'s operational snapshot: today\'s revenue, pending/assigned/active/failed order counts, COD pending amount, and recent activity. Use this for "today\'s revenue" or a general status check.',
    inputSchema: aiGetBusinessDashboardInputSchema,
    displayType: "dashboard",
    run: (user) => getBusinessDashboard(user),
  },
  get_business_analytics: {
    description:
      'Get analytics over a date range: order/revenue totals, delivery success rate, and per-delivery-staff performance sorted by most delivered (use this to find the top-performing delivery staff). Use this for "this month\'s revenue", "who is my top delivery boy", or "delivery success rate".',
    inputSchema: aiGetBusinessAnalyticsInputSchema,
    mcpShape: { ...aiGetBusinessAnalyticsInputSchema.shape, ...DATE_RANGE_MCP_OVERRIDE },
    displayType: "analytics",
    permission: STAFF_PERMISSION.VIEW_ANALYTICS,
    run: (user, input) => getBusinessAnalytics(user, input),
  },
};

/**
 * Mutating tool definitions. Unlike the read tools, `execute` never runs
 * inside the same call that validated the input — buildOpsMcpServer's
 * handler pauses first (see below) and only calls `execute` after the
 * user's own confirm/cancel request resolves the pause.
 */
const MUTATING_TOOLS = {
  create_order: {
    description:
      "Create a new order for an existing customer — resolve the customer's id with list_customers first. Pauses for the user's explicit confirmation before the order is actually created.",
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
    description:
      "Assign (or reassign) an order to a delivery staff member — resolve both ids first via list_orders/list_delivery_staff. Pauses for confirmation.",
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
    description:
      "Move an order to a new status (e.g. out for delivery, arrived, delivered). Do not use this to assign a staff member (use assign_order) or to cancel (use cancel_order). Pauses for confirmation.",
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
    description: "Cancel an order. Destructive and hard to reverse — always pauses for the user's explicit confirmation.",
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

function jsonResult(data, isError = false) {
  return { content: [{ type: "text", text: JSON.stringify(data) }], isError };
}

/**
 * One in-flight conversation turn. Registered in `activeTurns` under the
 * Claude Agent SDK's own session_id the moment it's known (see
 * runConsumptionLoop), which doubles as the id the client round-trips as
 * `sessionId`. `settleWaiter` is armed fresh by whichever HTTP request is
 * currently waiting (startTurn or continueTurn) and fired exactly once by
 * whatever happens next (a mutating tool pausing, or the whole turn ending)
 * — see armWaiter/fireWaiter.
 */
function createTurnState() {
  return {
    claudeSessionId: null,
    toolCalls: [],
    replyText: null,
    pendingAction: null,
    confirmResolver: null,
    settleWaiter: null,
    resultSubtype: null,
    finalText: null,
    stopReason: null,
    finished: false,
    abortController: new AbortController(),
    expiryTimer: null,
  };
}

const activeTurns = new Map();

function armWaiter(turn) {
  return new Promise((resolve) => {
    turn.settleWaiter = resolve;
  });
}

function fireWaiter(turn, event) {
  const settle = turn.settleWaiter;
  turn.settleWaiter = null;
  if (settle) settle(event);
}

function cleanupTurn(turn) {
  if (turn.expiryTimer) clearTimeout(turn.expiryTimer);
  if (turn.claudeSessionId && activeTurns.get(turn.claudeSessionId) === turn) {
    activeTurns.delete(turn.claudeSessionId);
  }
}

function scheduleExpiry(turn) {
  turn.expiryTimer = setTimeout(() => {
    if (turn.finished) return;
    turn.abortController.abort();
  }, PENDING_TURN_TTL_MS);
  if (typeof turn.expiryTimer.unref === "function") turn.expiryTimer.unref();
}

/**
 * Builds one read tool for the MCP server. Runs and returns immediately —
 * no pausing. Never throws: a validation failure, a permission denial, or
 * any thrown AppError all become a normal (isError) tool result the model
 * can relay conversationally. Anything that isn't an AppError is logged
 * server-side and never leaked to the model or the user, matching
 * handleApiError.js's "log unexpected, never leak" rule.
 */
function buildReadTool(name, def, user, turn) {
  return tool(name, def.description, def.mcpShape ?? def.inputSchema.shape, async (rawInput) => {
    const parsed = def.inputSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      return jsonResult({ error: "Those details weren't valid — please clarify and try again." }, true);
    }
    try {
      if (def.permission) await assertStaffPermission(user, def.permission);
      const data = await def.run(user, parsed.data);
      turn.toolCalls.push({ tool: name, displayType: def.displayType, data });
      return jsonResult(data);
    } catch (error) {
      const safeMessage =
        error instanceof AppError ? error.message : "Could not complete that request right now.";
      if (!(error instanceof AppError)) {
        console.error(`[opsAiAssistant.service] read tool "${name}" failed`, error);
      }
      return jsonResult({ error: safeMessage }, true);
    }
  });
}

/**
 * Builds one mutating tool. Validates and builds a preview immediately,
 * then PAUSES right here — inside the handler, not via canUseTool — by
 * awaiting a promise only continueTurn() can resolve, after the user's own
 * confirm/cancel request arrives. Claude never sees that a pause happened;
 * from its side the tool call just took a while and came back with either
 * `{cancelled:true}` or the real result, exactly like a slow read tool.
 */
function buildMutatingTool(name, def, user, turn, meta) {
  return tool(name, def.description, def.inputSchema.shape, async (rawInput) => {
    const parsed = def.inputSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      return jsonResult(
        { error: "Those details weren't complete or valid — please clarify and try again." },
        true
      );
    }

    try {
      if (def.permission) await assertStaffPermission(user, def.permission);
      const preview = await def.buildPreview(user, parsed.data);

      const decision = await new Promise((resolve, reject) => {
        turn.pendingAction = { tool: name, danger: Boolean(def.danger), input: parsed.data, preview };
        turn.confirmResolver = resolve;
        turn.abortController.signal.addEventListener(
          "abort",
          () => reject(new Error("This conversation timed out waiting for a confirmation.")),
          { once: true }
        );
        fireWaiter(turn, "pending");
      });
      turn.pendingAction = null;

      if (decision === "cancel") {
        return jsonResult({ cancelled: true });
      }

      if (def.permission) await assertStaffPermission(user, def.permission);
      const result = await def.execute(user, parsed.data, meta);
      turn.toolCalls.push({ tool: name, displayType: def.resultDisplayType, data: result });
      return jsonResult(result);
    } catch (error) {
      const safeMessage =
        error instanceof AppError ? error.message : "Could not complete that action right now.";
      if (!(error instanceof AppError)) {
        console.error(`[opsAiAssistant.service] mutating tool "${name}" failed`, error);
      }
      return jsonResult({ error: safeMessage }, true);
    }
  });
}

function buildOpsMcpServer(user, turn, meta) {
  const tools = [
    ...Object.entries(READ_TOOLS).map(([name, def]) => buildReadTool(name, def, user, turn)),
    ...Object.entries(MUTATING_TOOLS).map(([name, def]) => buildMutatingTool(name, def, user, turn, meta)),
  ];
  // alwaysLoad: true — otherwise the SDK defers MCP tool schemas behind the
  // ToolSearch built-in by default, which we deliberately disallow below
  // (this is a fixed 14-tool business surface, not something worth an
  // extra search round-trip for), and Claude would have no way to discover
  // any of these tools exist at all.
  return createSdkMcpServer({ name: SERVER_NAME, version: "1.0.0", tools, alwaysLoad: true });
}

function qualifiedToolNames() {
  return [...Object.keys(READ_TOOLS), ...Object.keys(MUTATING_TOOLS)].map(
    (name) => `mcp__${SERVER_NAME}__${name}`
  );
}

/**
 * Hard code-level deny-by-default gate, independent of DISALLOWED_BUILTIN_TOOLS
 * and settingSources. Observed empirically: the spawned Claude Code
 * subprocess can expose a much larger tool set than the documented
 * built-ins (org/workspace-level tools tied to the OAuth token's policy
 * tier — Artifact, Workflow, SendMessage, CronCreate, etc.), and
 * `settingSources: []` does NOT suppress those. allowedTools already
 * auto-approves our own tools without ever calling this (confirmed:
 * bare allowedTools entries short-circuit canUseTool entirely) — this
 * callback only ever runs for something we did NOT list, so it must
 * always deny.
 */
async function denyAnythingNotOurs(toolName) {
  if (qualifiedToolNames().includes(toolName)) return { behavior: "allow" };
  return { behavior: "deny", message: "This tool isn't available to the ops assistant." };
}

/**
 * Consumes the query() async generator to completion, updating `turn` as
 * messages arrive and firing the waiter whenever a mutating tool pauses or
 * the whole turn ends. Deliberately not awaited by its caller — it keeps
 * running in the background across the HTTP request that started it, which
 * is exactly what lets a paused confirmation survive into a second request.
 */
async function runConsumptionLoop(turn, asyncGenerator) {
  try {
    for await (const message of asyncGenerator) {
      if (message.type === "system" && message.subtype === "init") {
        turn.claudeSessionId = message.session_id;
        activeTurns.set(turn.claudeSessionId, turn);
        scheduleExpiry(turn);
      } else if (message.type === "assistant") {
        const textBlock = message.message.content.find((block) => block.type === "text");
        if (textBlock?.text) turn.replyText = textBlock.text;
      } else if (message.type === "result") {
        turn.resultSubtype = message.subtype;
        turn.finalText = message.subtype === "success" ? message.result : null;
        turn.stopReason = message.stop_reason ?? null;
        turn.finished = true;
      }
    }
  } catch (error) {
    turn.error = error;
    turn.finished = true;
  } finally {
    if (turn.finished) {
      fireWaiter(turn, "done");
      cleanupTurn(turn);
    }
  }
}

function buildResponse(turn, event) {
  const toolCalls = turn.toolCalls.splice(0);
  const sessionId = turn.claudeSessionId ?? undefined;

  if (event === "pending") {
    return { reply: turn.replyText, pendingAction: turn.pendingAction, toolCalls, sessionId };
  }

  if (event === "timeout") {
    return {
      reply: "I'm having trouble reaching the AI assistant right now — please try again shortly.",
      pendingAction: null,
      toolCalls,
      sessionId,
    };
  }

  // event === "done"
  if (turn.error) {
    console.error("[opsAiAssistant.service] converseOpsAssistant failed", turn.error);
    return {
      reply: "I'm having trouble reaching the AI assistant right now — please try again shortly.",
      pendingAction: null,
      toolCalls,
      sessionId,
    };
  }
  if (turn.stopReason === "refusal") {
    return {
      reply: "Sorry, I can't help with that — could you rephrase your request?",
      pendingAction: null,
      toolCalls,
      sessionId,
    };
  }
  if (turn.resultSubtype === "success") {
    return {
      reply: turn.finalText || turn.replyText || "Done.",
      pendingAction: null,
      toolCalls,
      sessionId,
    };
  }
  if (turn.resultSubtype === "error_max_turns") {
    return {
      reply: "Let's continue this in a moment — please try sending your last message again.",
      pendingAction: null,
      toolCalls,
      sessionId,
    };
  }
  return {
    reply: "Sorry, something went wrong on my end — could you try that again?",
    pendingAction: null,
    toolCalls,
    sessionId,
  };
}

async function waitForEvent(turn, waiterPromise) {
  let timeoutHandle;
  const timeout = new Promise((resolve) => {
    timeoutHandle = setTimeout(() => resolve("timeout"), TURN_WAIT_TIMEOUT_MS);
  });
  try {
    return await Promise.race([waiterPromise, timeout]);
  } finally {
    clearTimeout(timeoutHandle);
  }
}

async function startTurn(user, { message, sessionId }, meta) {
  if (sessionId && activeTurns.has(sessionId) && !activeTurns.get(sessionId).finished) {
    return {
      reply: "I'm still working on your last message — one moment.",
      pendingAction: null,
      toolCalls: [],
      sessionId,
    };
  }

  const turn = createTurnState();
  const waiterPromise = armWaiter(turn);
  const server = buildOpsMcpServer(user, turn, meta);

  const asyncGenerator = query({
    prompt: message,
    options: {
      resume: sessionId || undefined,
      settingSources: [],
      systemPrompt: buildSystemPrompt(),
      model: env.ANTHROPIC_MODEL,
      mcpServers: { [SERVER_NAME]: server },
      allowedTools: qualifiedToolNames(),
      disallowedTools: DISALLOWED_BUILTIN_TOOLS,
      canUseTool: denyAnythingNotOurs,
      maxTurns: MAX_TOOL_ITERATIONS,
      abortController: turn.abortController,
    },
  });

  runConsumptionLoop(turn, asyncGenerator);
  const event = await waitForEvent(turn, waiterPromise);
  return buildResponse(turn, event);
}

async function continueTurn(sessionId, confirmAction) {
  const turn = activeTurns.get(sessionId);
  if (!turn || !turn.confirmResolver || turn.finished) {
    return {
      reply: "There's nothing pending to confirm — what would you like to do?",
      pendingAction: null,
      toolCalls: [],
      sessionId,
    };
  }

  const waiterPromise = armWaiter(turn);
  const resolve = turn.confirmResolver;
  turn.confirmResolver = null;
  resolve(confirmAction);

  const event = await waitForEvent(turn, waiterPromise);
  return buildResponse(turn, event);
}

/**
 * Multi-turn conversational ops assistant for Business Owner/Manager users.
 * Unlike the older raw-Messages-API design, the client no longer resends
 * conversation history — it round-trips an opaque `sessionId` instead,
 * which keys activeTurns/the Agent SDK's own resumable session. Never
 * throws.
 */
export async function converseOpsAssistant(user, { sessionId, message, confirmAction }, meta) {
  if (!isAgentSdkConfigured()) {
    return {
      reply:
        "The AI ops assistant isn't set up for this business yet — please use the dashboard directly for now.",
      pendingAction: null,
      toolCalls: [],
      sessionId,
    };
  }

  try {
    if (confirmAction) {
      return await continueTurn(sessionId, confirmAction);
    }
    return await startTurn(user, { message, sessionId }, meta);
  } catch (error) {
    console.error("[opsAiAssistant.service] converseOpsAssistant failed", error);
    return {
      reply: "I'm having trouble reaching the AI assistant right now — please try again shortly.",
      pendingAction: null,
      toolCalls: [],
      sessionId,
    };
  }
}
