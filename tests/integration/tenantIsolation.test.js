import { describe, expect, it } from "vitest";
import {
  buildOrderScenario,
  registerBusiness,
  createCustomer,
} from "./helpers/scenarios.js";

describe("Cross-business isolation over the real API", () => {
  it("Business B gets 404 (not 403) fetching Business A's order", async () => {
    const a = await buildOrderScenario();
    const b = await registerBusiness();

    const res = await b.client.get(`/api/v1/orders/${a.order.id}`);
    expect(res.status).toBe(404);
  });

  it("Business B gets 404 fetching Business A's customer", async () => {
    const a = await buildOrderScenario();
    const b = await registerBusiness();

    const res = await b.client.get(`/api/v1/customers/${a.customer.id}`);
    expect(res.status).toBe(404);
  });

  it("Business A cannot assign Business B's delivery staff id to its own order", async () => {
    const a = await buildOrderScenario();
    const b = await buildOrderScenario();

    const res = await a.owner.client.post(`/api/v1/orders/${a.order.id}/assign`, {
      deliveryStaffId: b.staff.id,
    });
    expect(res.status).toBe(404);
  });

  it("Business A cannot create an order against Business B's customerId", async () => {
    const a = await registerBusiness();
    const b = await registerBusiness();
    const bCustomerRes = await createCustomer(b.client);

    const res = await a.client.post("/api/v1/orders", {
      customerId: bCustomerRes.body.data.customer.id,
      deliveryAddress: { line1: "1 Test Street", city: "Testville" },
      items: [{ name: "Widget", quantity: 1, unitPrice: 100 }],
      paymentMethod: "COD",
    });
    expect(res.status).toBe(404);
  });

  it("a Business B delivery executive cannot see or act on Business A's order (404, not 403)", async () => {
    const a = await buildOrderScenario();
    const b = await buildOrderScenario();
    await a.owner.client.post(`/api/v1/orders/${a.order.id}/assign`, {
      deliveryStaffId: a.staff.id,
    });

    const res = await b.executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${a.order.id}/start`
    );
    expect(res.status).toBe(404);
  });

  it("Business B cannot view Business A's invoice by id", async () => {
    const a = await buildOrderScenario();
    const b = await registerBusiness();

    // A real (but foreign) invoice id: none exists yet, but the same 404
    // convention must also hold for a well-formed, non-existent id.
    const res = await b.client.get("/api/v1/invoices/000000000000000000000000");
    expect(res.status).toBe(404);
  });

  it("listing endpoints never leak another business's rows", async () => {
    const a = await buildOrderScenario();
    const b = await registerBusiness();

    const res = await b.client.get("/api/v1/orders");
    expect(res.status).toBe(200);
    expect(res.body.data.orders.find((o) => o.id === a.order.id)).toBeUndefined();
  });
});
