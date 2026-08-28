import { describe, expect, it } from "vitest";
import { createApiClient } from "../integration/helpers/apiClient.js";
import {
  registerBusiness,
  buildOrderScenario,
} from "../integration/helpers/scenarios.js";
import { signAccessTokenRaw, secondsAgo, secondsFromNow } from "./helpers/tokens.js";

describe("Unauthorized API access", () => {
  it("every protected route rejects a request with no session cookie at all (401)", async () => {
    const client = createApiClient();
    const routes = [
      ["get", "/api/v1/orders"],
      ["get", "/api/v1/customers"],
      ["get", "/api/v1/delivery-staff"],
      ["get", "/api/v1/invoices"],
      ["get", "/api/v1/payments"],
      ["get", "/api/v1/dashboard/business"],
      ["get", "/api/v1/delivery-executive/deliveries"],
    ];
    for (const [method, path] of routes) {
      const res = await client[method](path);
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("a garbage/tampered cookie value is rejected the same way as no cookie", async () => {
    const client = createApiClient();
    client.setCookie("df_access_token", "not.a.real.jwt");
    const res = await client.get("/api/v1/orders");
    expect(res.status).toBe(401);
  });

  it("a token signed with the WRONG secret is rejected (proves signature verification actually runs)", async () => {
    const owner = await registerBusiness();
    const forged = await signAccessTokenRaw({
      sub: "000000000000000000000000",
      role: "BUSINESS_OWNER",
      businessId: owner.business.id,
      secret: new TextEncoder().encode(
        "a-completely-different-attacker-controlled-secret-000"
      ),
    });
    const client = createApiClient();
    client.setCookie("df_access_token", forged);
    const res = await client.get("/api/v1/orders");
    expect(res.status).toBe(401);
  });
});

describe("Wrong role", () => {
  it("a Customer cannot reach Business Owner/Manager order management", async () => {
    const owner = await registerBusiness();
    const customerClient = createApiClient();
    const registerRes = await customerClient.post("/api/v1/auth/register-customer", {
      businessSlug: owner.business.slug,
      name: "Portal Customer",
      email: `customer.${Date.now()}@example.test`,
      password: "TestPass123",
      phone: "9200000001",
    });
    expect(registerRes.status).toBe(201);

    const res = await customerClient.get("/api/v1/orders");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("a Delivery Executive cannot reach the manager-only orders list", async () => {
    const { executiveClient } = await buildOrderScenario();
    const res = await executiveClient.get("/api/v1/orders");
    expect(res.status).toBe(403);
  });

  it("a Business Owner cannot reach the delivery-executive's own worklist route", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.get("/api/v1/delivery-executive/deliveries");
    expect(res.status).toBe(403);
  });

  it("a non-SUPER_ADMIN cannot reach the platform-admin surface", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.get("/api/v1/super-admin/businesses");
    expect(res.status).toBe(403);
  });
});

describe("Expired authentication", () => {
  it("an access token past its exp claim is rejected (401), even with a correct signature", async () => {
    const owner = await registerBusiness();
    const meRes = await owner.client.get("/api/v1/auth/me");
    const businessId = meRes.body.data.business.id;
    const userId = meRes.body.data.user.id;

    const expired = await signAccessTokenRaw({
      sub: userId,
      role: "BUSINESS_OWNER",
      businessId,
      expiresAtSeconds: secondsAgo(60),
    });
    const client = createApiClient();
    client.setCookie("df_access_token", expired);

    const res = await client.get("/api/v1/orders");
    expect(res.status).toBe(401);
  });

  it("a token that is not yet expired still works (control case for the test above)", async () => {
    const owner = await registerBusiness();
    const meRes = await owner.client.get("/api/v1/auth/me");

    const valid = await signAccessTokenRaw({
      sub: meRes.body.data.user.id,
      role: "BUSINESS_OWNER",
      businessId: meRes.body.data.business.id,
      expiresAtSeconds: secondsFromNow(900),
    });
    const client = createApiClient();
    client.setCookie("df_access_token", valid);

    const res = await client.get("/api/v1/orders");
    expect(res.status).toBe(200);
  });

  it("deactivating a user immediately invalidates their still-unexpired access token", async () => {
    // Suspending a Delivery Executive (deliveryStaff.service.js keeps
    // User.isActive in sync with DeliveryStaff.status) must cut off an
    // already-issued token on the very next request, not just future logins.
    const { owner, staff, executiveClient } = await buildOrderScenario();

    const before = await executiveClient.get("/api/v1/auth/me");
    expect(before.status).toBe(200);

    const suspendRes = await owner.client.patch(
      `/api/v1/delivery-staff/${staff.id}/status`,
      {
        status: "SUSPENDED",
      }
    );
    expect(suspendRes.status).toBe(200);

    const after = await executiveClient.get("/api/v1/auth/me");
    expect(after.status).toBe(401);
  });
});
