import { describe, expect, it } from "vitest";
import { buildOrderScenario, createDeliveryExecutive } from "./helpers/scenarios.js";

async function driveToOutForDelivery(scenario) {
  const { owner, order, staff, executiveClient } = scenario;
  await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
    deliveryStaffId: staff.id,
  });
  await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
}

describe("POST /api/v1/delivery-executive/deliveries/:id/report-failure", () => {
  it("records a failed attempt and moves the order to DELIVERY_ATTEMPTED", async () => {
    const scenario = await buildOrderScenario();
    await driveToOutForDelivery(scenario);
    const { order, executiveClient } = scenario;

    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/report-failure`,
      { reason: "CUSTOMER_UNAVAILABLE", notes: "No one answered the door" }
    );

    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("DELIVERY_ATTEMPTED");
    expect(res.body.data.order.deliveryAttempts).toHaveLength(1);
    expect(res.body.data.order.deliveryAttempts[0].reason).toBe("CUSTOMER_UNAVAILABLE");
  });

  it("requires notes when the reason is OTHER (400)", async () => {
    const scenario = await buildOrderScenario();
    await driveToOutForDelivery(scenario);
    const { order, executiveClient } = scenario;

    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/report-failure`,
      { reason: "OTHER" }
    );
    expect(res.status).toBe(400);
  });

  it("refuses to report a failure before the executive is even out for delivery (still ASSIGNED)", async () => {
    const scenario = await buildOrderScenario();
    const { owner, order, staff, executiveClient } = scenario;
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });

    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/report-failure`,
      { reason: "CUSTOMER_UNAVAILABLE", notes: "n/a" }
    );
    expect(res.status).toBe(409);
  });
});

describe("POST /api/v1/orders/:id/retry", () => {
  async function driveToAttempted() {
    const scenario = await buildOrderScenario();
    await driveToOutForDelivery(scenario);
    const { order, executiveClient } = scenario;
    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/report-failure`,
      { reason: "WRONG_ADDRESS", notes: "Gate code didn't work" }
    );
    return scenario;
  }

  it("re-dispatches the same executive back to ASSIGNED", async () => {
    const scenario = await driveToAttempted();
    const { owner, order, staff } = scenario;

    const res = await owner.client.post(`/api/v1/orders/${order.id}/retry`, {});
    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("ASSIGNED");
    expect(res.body.data.order.deliveryStaff.id).toBe(staff.id);
  });

  it("can retry with a different executive", async () => {
    const scenario = await driveToAttempted();
    const { owner, order } = scenario;
    const { res: newStaffRes } = await createDeliveryExecutive(owner.client);
    const newStaffId = newStaffRes.body.data.deliveryExecutive.id;

    const res = await owner.client.post(`/api/v1/orders/${order.id}/retry`, {
      deliveryStaffId: newStaffId,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.order.deliveryStaff.id).toBe(newStaffId);
  });

  it("refuses to retry an order that was never attempted (still PENDING)", async () => {
    const scenario = await buildOrderScenario();
    const res = await scenario.owner.client.post(
      `/api/v1/orders/${scenario.order.id}/retry`,
      {}
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("ORDER_NOT_RETRYABLE");
  });

  it("a Delivery Executive cannot call the manager-only retry endpoint (403)", async () => {
    const scenario = await driveToAttempted();
    const res = await scenario.executiveClient.post(
      `/api/v1/orders/${scenario.order.id}/retry`,
      {}
    );
    expect(res.status).toBe(403);
  });
});
