import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  registerBusiness,
  createCustomer,
  createOrder,
} from "../integration/helpers/scenarios.js";
import {
  markPaymentAwaitingGateway,
  findPaymentByOrderId,
  readPaymentRaw,
} from "./helpers/directDb.js";

const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

function signWebhookBody(rawBody) {
  return createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");
}

async function postWebhook(rawBody, signature) {
  return fetch(`${process.env.BASE_URL}/api/v1/webhooks/razorpay`, {
    method: "POST",
    headers: { "x-razorpay-signature": signature },
    body: rawBody,
  });
}

function buildCapturedEventBody({
  gatewayOrderId,
  gatewayPaymentId,
  businessId,
  paymentId,
  amount,
}) {
  return JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: gatewayPaymentId,
          order_id: gatewayOrderId,
          amount: Math.round(amount * 100),
          status: "captured",
          notes: { businessId, paymentId },
        },
      },
    },
  });
}

/**
 * A fresh ONLINE-method order, with its Payment doc already carrying a
 * gatewayOrderId — the state initiateOnlinePayment() would leave it in after
 * a real (never called in tests — no live gateway) checkout session started.
 * Returns the raw Payment doc id/businessId, since the sanitized order API
 * never exposes them.
 */
async function buildOnlineOrder() {
  const owner = await registerBusiness();
  const customerRes = await createCustomer(owner.client);
  const orderRes = await createOrder(owner.client, customerRes.body.data.customer.id, {
    paymentMethod: "ONLINE",
    items: [{ name: "Gift Card", quantity: 1, unitPrice: 500 }],
  });
  const order = orderRes.body.data.order;
  const gatewayOrderId = `order_test_${order.id}`;

  const payment = await findPaymentByOrderId(owner.business.id, order.id);
  await markPaymentAwaitingGateway(payment._id, { gatewayOrderId });

  return {
    owner,
    order,
    gatewayOrderId,
    paymentId: String(payment._id),
    businessId: owner.business.id,
  };
}

describe("POST /api/v1/webhooks/razorpay — duplicate/replayed callbacks", () => {
  it("rejects a webhook with an invalid signature (400), state untouched", async () => {
    const { gatewayOrderId, paymentId, businessId, order } = await buildOnlineOrder();
    const rawBody = buildCapturedEventBody({
      gatewayOrderId,
      gatewayPaymentId: "pay_forged",
      businessId,
      paymentId,
      amount: order.totalAmount,
    });

    const res = await postWebhook(rawBody, "0".repeat(64));
    expect(res.status).toBe(400);

    const payment = await readPaymentRaw(paymentId);
    expect(payment.status).toBe("PENDING");
  });

  it("a validly-signed capture event marks the payment PAID exactly once, and a replay is a safe no-op", async () => {
    const { gatewayOrderId, paymentId, businessId, order } = await buildOnlineOrder();
    const rawBody = buildCapturedEventBody({
      gatewayOrderId,
      gatewayPaymentId: "pay_test_capture_1",
      businessId,
      paymentId,
      amount: order.totalAmount,
    });
    const signature = signWebhookBody(rawBody);

    const first = await postWebhook(rawBody, signature);
    expect(first.status).toBe(200);
    const firstJson = await first.json();
    expect(firstJson.data.handled).toBe(true);

    const afterFirst = await readPaymentRaw(paymentId);
    expect(afterFirst.status).toBe("PAID");
    expect(afterFirst.transactions).toHaveLength(1);

    // Replay the exact same (signature, body) pair — Razorpay itself retries
    // webhooks until it sees a 2xx, so a real duplicate delivery must be a
    // harmless no-op, not a second state change or a second transaction log
    // entry.
    const second = await postWebhook(rawBody, signature);
    expect(second.status).toBe(200);
    const secondJson = await second.json();
    expect(secondJson.data.handled).toBe(false); // matched no document — dedupe filter excluded it

    const afterSecond = await readPaymentRaw(paymentId);
    expect(afterSecond.status).toBe("PAID");
    expect(afterSecond.transactions).toHaveLength(1); // still exactly one — no duplicate
    expect(new Date(afterSecond.paidAt).getTime()).toBe(
      new Date(afterFirst.paidAt).getTime()
    ); // not re-stamped on replay
  });

  it("a payment.failed event never downgrades an already-PAID payment (late/reordered webhook safety)", async () => {
    const { gatewayOrderId, paymentId, businessId, order } = await buildOnlineOrder();

    const captureBody = buildCapturedEventBody({
      gatewayOrderId,
      gatewayPaymentId: "pay_test_capture_2",
      businessId,
      paymentId,
      amount: order.totalAmount,
    });
    await postWebhook(captureBody, signWebhookBody(captureBody));

    const failedBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_capture_2",
            order_id: gatewayOrderId,
            amount: Math.round(order.totalAmount * 100),
            status: "failed",
            notes: { businessId, paymentId },
            error_description: "insufficient funds (forged late webhook)",
          },
        },
      },
    });
    await postWebhook(failedBody, signWebhookBody(failedBody));

    const finalState = await readPaymentRaw(paymentId);
    expect(finalState.status).toBe("PAID"); // never downgraded
  });
});
