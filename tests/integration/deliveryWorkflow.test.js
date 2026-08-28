import { describe, expect, it } from "vitest";
import { buildOrderScenario } from "./helpers/scenarios.js";
import { waitForOtpCode } from "./helpers/serverLog.js";

// A minimal valid 1x1 transparent PNG — small enough to stay well under
// PHOTO_MAX_BYTES/SIGNATURE_MAX_BYTES, real enough to exercise
// decodeProofImage's actual base64/content-type parsing.
const TINY_PNG_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("Order assignment -> full delivery workflow (happy path)", () => {
  it("PENDING order can be assigned to an active executive", async () => {
    const { owner, order, staff } = await buildOrderScenario();

    const res = await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("ASSIGNED");
    expect(res.body.data.order.deliveryStaff.id).toBe(staff.id);
  });

  it("walks ASSIGNED -> OUT_FOR_DELIVERY -> ARRIVED -> OTP_VERIFIED -> DELIVERED as the executive", async () => {
    const { owner, order, staff, customer, executiveClient } = await buildOrderScenario();
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });

    const startRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/start`
    );
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.order.status).toBe("OUT_FOR_DELIVERY");

    const arrivedRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/arrived`
    );
    expect(arrivedRes.status).toBe(200);
    expect(arrivedRes.body.data.order.status).toBe("ARRIVED");
    // The executive's own response must never contain the plaintext OTP.
    expect(arrivedRes.body.data.order.proofOfDelivery?.otpCode ?? null).toBeNull();

    const code = await waitForOtpCode(customer.phone);
    const verifyRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code }
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.order.status).toBe("OTP_VERIFIED");

    const photoRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/photo`,
      { imageDataUri: TINY_PNG_DATA_URI }
    );
    expect(photoRes.status).toBe(200);

    const signatureRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/signature`,
      { imageDataUri: TINY_PNG_DATA_URI }
    );
    expect(signatureRes.status).toBe(200);

    const gpsRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/gps`,
      { latitude: 12.9716, longitude: 77.5946, accuracyMeters: 15 }
    );
    expect(gpsRes.status).toBe(200);

    const completeRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/complete`
    );
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.order.status).toBe("DELIVERED");
    expect(completeRes.body.data.order.proofOfDelivery.completedAt).toBeTruthy();
  });

  it("refuses to complete a delivery missing required proof (PROOF_INCOMPLETE)", async () => {
    const { owner, order, staff, customer, executiveClient } = await buildOrderScenario();
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });
    await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/arrived`
    );
    const code = await waitForOtpCode(customer.phone);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code }
    );
    // Skips photo/signature/GPS entirely.

    const completeRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/complete`
    );
    expect(completeRes.status).toBe(409);
    expect(completeRes.body.error.code).toBe("PROOF_INCOMPLETE");
  });

  it("cash-on-delivery collection marks the payment PAID for the exact order total", async () => {
    const { owner, order, staff, customer, executiveClient } = await buildOrderScenario({
      order: { paymentMethod: "COD" },
    });
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });
    await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/arrived`
    );
    const code = await waitForOtpCode(customer.phone);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code }
    );

    const collectRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/collect-cod`,
      { collectedAmount: order.totalAmount }
    );
    expect(collectRes.status).toBe(200);
    expect(collectRes.body.data.order.payment.status).toBe("PAID");
    expect(collectRes.body.data.order.payment.cod.collectedAmount).toBe(
      order.totalAmount
    );
  });
});

describe("Business — viewing a completed order, payment, and invoice", () => {
  async function deliverFullOrder() {
    const scenario = await buildOrderScenario({ order: { paymentMethod: "COD" } });
    const { owner, order, staff, customer, executiveClient } = scenario;
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });
    await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/arrived`
    );
    const code = await waitForOtpCode(customer.phone);
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code }
    );
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/photo`,
      {
        imageDataUri: TINY_PNG_DATA_URI,
      }
    );
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/signature`,
      { imageDataUri: TINY_PNG_DATA_URI }
    );
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/proof/gps`,
      {
        latitude: 12.9716,
        longitude: 77.5946,
        accuracyMeters: 15,
      }
    );
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/complete`
    );
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/collect-cod`,
      { collectedAmount: order.totalAmount }
    );
    return scenario;
  }

  it("the Business Owner sees the completed order with DELIVERED status and PAID payment", async () => {
    const { owner, order } = await deliverFullOrder();
    const res = await owner.client.get(`/api/v1/orders/${order.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("DELIVERED");
    expect(res.body.data.order.payment.status).toBe("PAID");
  });

  it("an invoice was auto-generated and is reachable via the invoices API", async () => {
    const { owner, order } = await deliverFullOrder();

    const listRes = await owner.client.get("/api/v1/invoices");
    expect(listRes.status).toBe(200);
    const match = listRes.body.data.invoices.find((inv) => inv.orderId === order.id);
    expect(match).toBeTruthy();
    expect(match.status).toBe("PAID");

    const detailRes = await owner.client.get(`/api/v1/invoices/${match.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.invoice.order.id).toBe(order.id);
    expect(detailRes.body.data.invoice.totalAmount).toBe(order.totalAmount);
  });

  it("the business dashboard reflects the completed delivery", async () => {
    const { owner } = await deliverFullOrder();
    const res = await owner.client.get("/api/v1/dashboard/business");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("business analytics is reachable for the Owner", async () => {
    const { owner } = await deliverFullOrder();
    const res = await owner.client.get("/api/v1/analytics/business");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
