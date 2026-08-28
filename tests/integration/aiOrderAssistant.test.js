import { describe, expect, it } from "vitest";
import { createApiClient } from "./helpers/apiClient.js";
import { registerBusiness, registerAndLoginCustomer } from "./helpers/scenarios.js";

describe("POST /api/v1/customers/me/ai-assistant", () => {
  it("rejects a non-customer role (403)", async () => {
    const owner = await registerBusiness();

    const res = await owner.client.post("/api/v1/customers/me/ai-assistant", {
      history: [],
      message: "I'd like to place an order",
    });

    expect(res.status).toBe(403);
  });

  it("requires authentication (401)", async () => {
    const anonymousClient = createApiClient();

    const res = await anonymousClient.post("/api/v1/customers/me/ai-assistant", {
      history: [],
      message: "I'd like to place an order",
    });

    expect(res.status).toBe(401);
  });

  it("degrades gracefully instead of erroring when the AI isn't configured", async () => {
    const owner = await registerBusiness();
    const customer = await registerAndLoginCustomer(owner.business.slug);

    const res = await customer.client.post("/api/v1/customers/me/ai-assistant", {
      history: [],
      message: "I'd like to place an order",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.orderCreated).toBe(false);
    expect(res.body.data.order).toBeNull();
    expect(typeof res.body.data.reply).toBe("string");
    expect(res.body.data.reply.length).toBeGreaterThan(0);
  });

  it("rejects an empty message with 400 VALIDATION_ERROR", async () => {
    const owner = await registerBusiness();
    const customer = await registerAndLoginCustomer(owner.business.slug);

    const res = await customer.client.post("/api/v1/customers/me/ai-assistant", {
      history: [],
      message: "",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
