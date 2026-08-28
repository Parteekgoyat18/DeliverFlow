import { describe, expect, it } from "vitest";
import { buildOrderScenario } from "../integration/helpers/scenarios.js";

describe("Invalid order-status transitions are rejected server-side", () => {
  it("cannot skip straight from PENDING to DELIVERED", async () => {
    const { owner, order } = await buildOrderScenario();
    const res = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "DELIVERED",
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("cannot move a CANCELLED (terminal) order anywhere else", async () => {
    const { owner, order } = await buildOrderScenario();
    const cancelRes = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "CANCELLED",
    });
    expect(cancelRes.status).toBe(200);

    const res = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "ASSIGNED",
    });
    expect(res.status).toBe(409);
  });

  it("rejects a toStatus value that isn't even a real status enum (400, not 500)", async () => {
    const { owner, order } = await buildOrderScenario();
    const res = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "NOT_A_REAL_STATUS",
    });
    expect(res.status).toBe(400);
  });

  it("moving to ASSIGNED without a deliveryStaffId is rejected even at the HTTP layer", async () => {
    const { owner, order } = await buildOrderScenario();
    const res = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "ASSIGNED",
    });
    expect(res.status).toBe(400);
  });

  it("optimistic concurrency: a stale expectedStatus is rejected even though the transition itself would be legal", async () => {
    const { owner, order, staff } = await buildOrderScenario();
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });

    const res = await owner.client.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "OUT_FOR_DELIVERY",
      expectedStatus: "PENDING", // stale — the order is actually ASSIGNED now
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("STALE_STATUS");
  });

  it("a Delivery Executive cannot drive status changes through the manager-only status endpoint (403 before any transition logic runs)", async () => {
    const { executiveClient, order } = await buildOrderScenario();
    const res = await executiveClient.post(`/api/v1/orders/${order.id}/status`, {
      toStatus: "CANCELLED",
    });
    expect(res.status).toBe(403);
  });

  it("the delivery-execution surface itself rejects skipping a state (verify OTP before arrival)", async () => {
    const { owner, order, staff, executiveClient } = await buildOrderScenario();
    await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
      deliveryStaffId: staff.id,
    });
    await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
    // Still OUT_FOR_DELIVERY — never marked arrived.

    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: "123456" }
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INVALID_STATUS_TRANSITION");
  });
});
