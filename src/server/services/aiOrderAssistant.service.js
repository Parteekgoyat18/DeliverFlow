import { getAnthropicClient, isAiConfigured } from "@/server/utils/anthropicClient";
import { env } from "@/server/config/env";
import { getTenantId } from "@/server/utils/tenant";
import { resolveOwnCustomer } from "@/server/services/customer.service";
import { getBusinessConfig } from "@/server/services/business.service";
import { createOrder } from "@/server/services/order.service";
import { aiCreateOrderInputSchema } from "@/server/validation/order.validation";
import { AppError } from "@/server/errors/AppError";

// A short-lived conversational call, not a batch job — bound well under the
// route's own lifetime so an AI outage degrades to a friendly chat reply in
// seconds instead of hanging the widget (same rationale as
// complaintClassifier.service.js's REQUEST_TIMEOUT_MS).
const REQUEST_TIMEOUT_MS = 20_000;
// Each real conversation needs at most one create_order call; this just caps
// how many Claude round trips a single request can burn through if the model
// misbehaves (e.g. keeps calling the tool without new user input).
const MAX_TOOL_ITERATIONS = 3;
// The client resends the full raw history every turn (this API is
// stateless, same as the rest of the app) — this bounds the token cost a
// single conversation can run up rather than adding a rate limiter.
const HISTORY_MAX_BYTES = 30_000;

const CREATE_ORDER_TOOL = {
  name: "create_order",
  description:
    "Create the customer's order. Only call this once every required detail has been gathered AND the customer has explicitly confirmed the full order summary.",
  input_schema: {
    type: "object",
    properties: {
      deliveryAddress: {
        type: "object",
        properties: {
          line1: { type: "string", description: "Street address" },
          line2: { type: "string" },
          city: { type: "string" },
          state: { type: "string" },
          postalCode: { type: "string" },
          landmark: { type: "string", description: "Nearby landmark to help find the address" },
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
            unitPrice: { type: "number", minimum: 0, description: "Price per unit the customer stated" },
            notes: { type: "string" },
          },
          required: ["name", "quantity", "unitPrice"],
        },
      },
      paymentMethod: { type: "string", enum: ["COD", "ONLINE"] },
      notes: { type: "string", description: "Any special instructions for the order" },
    },
    required: ["deliveryAddress", "items", "paymentMethod"],
  },
};

function buildSystemPrompt(deliverySettings) {
  const paymentOptions = [];
  if (deliverySettings.codEnabled) paymentOptions.push("Cash on Delivery (COD)");
  if (deliverySettings.onlinePaymentEnabled) paymentOptions.push("Online payment (ONLINE)");
  const paymentLine = paymentOptions.length
    ? `Accepted payment methods for this business: ${paymentOptions.join(" and ")}. Never offer a method not in this list.`
    : "This business has no payment method currently enabled in the app — tell the customer you can't place an order right now and they should contact the business directly, and do not call create_order.";

  return `You are a friendly ordering assistant for a local delivery-operations business (bakeries, pharmacies, restaurants, and similar). Help the customer place an order by gathering the following through natural conversation — ask about one or two things at a time, not a long list of questions at once:

- Delivery address: street address and city are required; landmark, state and postal code are optional but helpful.
- One or more items: for each, the item name, quantity, and unit price. This business has no fixed price list in the app yet, so ask the customer what price they expect to pay per item (e.g. from a menu or catalog they already know) — never invent a price.
- Payment method: ${paymentLine}
- Any special notes for the order (optional).

Once you have everything, summarize the full order — items with prices, the estimated total, the delivery address, and the payment method — and ask the customer to explicitly confirm it. Only call create_order after that confirmation. Never invent details the customer hasn't given you; ask instead of guessing. If create_order returns an error, explain it to the customer in plain language and offer to adjust the order.

You only help with placing an order on this app. If the customer asks about anything else (general knowledge, other topics, unrelated requests), do not answer it. Very politely let them know you're not able to help with that here, and gently guide them back to placing their order.`;
}

function sanitizeOrderResult(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    totalAmount: order.totalAmount,
  };
}

/**
 * Runs the create_order tool: validates the model's tool input independently
 * of the JSON schema already sent to Claude (never trust the model's output
 * blind, same rule complaintClassifier.service.js follows before writing to
 * the database), then delegates to the same createOrder used by the staff
 * order-creation route — customerId is always the caller's own resolved
 * Customer id, never anything the model or client supplied. Never throws:
 * every failure becomes a tool_result the model can relay conversationally.
 */
async function executeCreateOrderTool(user, customer, meta, rawInput) {
  const validated = aiCreateOrderInputSchema.safeParse(rawInput);
  if (!validated.success) {
    return {
      isError: true,
      result: { error: "Those order details weren't quite complete or valid — please clarify and try again." },
      order: null,
    };
  }

  try {
    const order = await createOrder(
      user,
      { ...validated.data, customerId: String(customer._id) },
      meta
    );
    const sanitized = sanitizeOrderResult(order);
    return { isError: false, result: sanitized, order: sanitized };
  } catch (error) {
    const message =
      error instanceof AppError ? error.message : "Could not create the order — please try again.";
    return { isError: true, result: { error: message }, order: null };
  }
}

/**
 * Multi-turn conversational order creation for the customer-facing AI
 * widget. Stateless like the rest of this API — the caller resends the full
 * raw Anthropic `history` every turn and gets it back updated, so no chat
 * session is persisted server-side. Never throws: every failure mode (AI not
 * configured, network error, refusal, malformed tool input, a rejected
 * order) resolves to a reply string the widget renders as an assistant
 * bubble, mirroring classifyComplaint's "AI outage never breaks the feature"
 * pattern.
 */
export async function converseOrderAssistant(user, { history, message }, meta) {
  if (!isAiConfigured()) {
    return {
      reply:
        "The AI ordering assistant isn't set up for this business yet — please place your order through the usual channel for now.",
      orderCreated: false,
      order: null,
      history,
    };
  }

  if (JSON.stringify(history).length > HISTORY_MAX_BYTES) {
    return {
      reply: "This conversation has gotten quite long — please start a new chat to place your order.",
      orderCreated: false,
      order: null,
      history: [],
    };
  }

  const customer = await resolveOwnCustomer(user);
  const tenantId = getTenantId(user);
  const { deliverySettings } = await getBusinessConfig(tenantId);
  const system = buildSystemPrompt(deliverySettings);
  const messages = [...history, { role: "user", content: message }];

  let orderCreated = null;

  try {
    const client = getAnthropicClient();

    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
      const response = await client.messages.create(
        {
          model: env.ANTHROPIC_MODEL,
          max_tokens: 1024,
          system,
          tools: [CREATE_ORDER_TOOL],
          messages,
          output_config: { effort: "medium" },
        },
        { timeout: REQUEST_TIMEOUT_MS }
      );

      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "refusal") {
        return {
          reply: "Sorry, I can't help with that — could you rephrase your order?",
          orderCreated: Boolean(orderCreated),
          order: orderCreated,
          history: messages,
        };
      }

      if (response.stop_reason !== "tool_use") {
        const textBlock = response.content.find((block) => block.type === "text");
        return {
          reply: textBlock?.text ?? "Sorry, I didn't catch that — could you try again?",
          orderCreated: Boolean(orderCreated),
          order: orderCreated,
          history: messages,
        };
      }

      const toolUse = response.content.find((block) => block.type === "tool_use");
      if (!toolUse) {
        return {
          reply: "Sorry, something went wrong on my end — could you try that again?",
          orderCreated: Boolean(orderCreated),
          order: orderCreated,
          history: messages,
        };
      }

      const { result, isError, order } = await executeCreateOrderTool(
        user,
        customer,
        meta,
        toolUse.input
      );
      if (order) orderCreated = order;

      messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: JSON.stringify(result),
            is_error: isError,
          },
        ],
      });
    }

    return {
      reply: "Let's continue this in a moment — please try sending your last message again.",
      orderCreated: Boolean(orderCreated),
      order: orderCreated,
      history: messages,
    };
  } catch {
    return {
      reply: "I'm having trouble reaching the AI assistant right now — please try again shortly.",
      orderCreated: Boolean(orderCreated),
      order: orderCreated,
      history: messages,
    };
  }
}
