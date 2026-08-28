import { describe, expect, it } from "vitest";
import { createApiClient } from "../integration/helpers/apiClient.js";
import {
  buildOrderScenario,
  registerBusiness,
  loginAs,
} from "../integration/helpers/scenarios.js";
import { signAccessTokenRaw } from "./helpers/tokens.js";
import { createSuperAdminDirect } from "./helpers/directDb.js";

const MALFORMED_IDS = [
  "not-an-object-id",
  "12345",
  "'; DROP TABLE orders; --",
  "000",
  "",
];

describe("Invalid IDs — malformed ObjectId path params never 500", () => {
  it.each(MALFORMED_IDS.filter(Boolean))(
    "GET /api/v1/orders/:id with %j returns 404, not 500",
    async (badId) => {
      const owner = await registerBusiness();
      const res = await owner.client.get(`/api/v1/orders/${encodeURIComponent(badId)}`);
      expect(res.status).toBe(404);
    }
  );

  it("a well-formed but non-existent ObjectId also 404s (existence not leaked either way)", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.get("/api/v1/orders/000000000000000000000000");
    expect(res.status).toBe(404);
  });

  it("a malformed id on a status-change action 404s rather than crashing", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.post("/api/v1/orders/not-a-valid-id/status", {
      toStatus: "CANCELLED",
    });
    expect(res.status).toBe(404);
  });
});

describe("Cross-business resource access — forged JWT claims are ignored", () => {
  it("a token whose businessId claim is spoofed to another tenant still resolves to the REAL user's own business", async () => {
    // authenticateRequest re-loads the user from the DB by `sub` and uses
    // the DB's user.businessId — the JWT payload's businessId claim is never
    // trusted for authorization (see server/utils/tenant.js). This proves
    // that even a token with a forged claim (impossible to produce without
    // the real secret, but tested here as a defense-in-depth check) can't
    // be used to reach another tenant's data through that claim.
    const a = await buildOrderScenario();
    const b = await registerBusiness();

    const meRes = await a.owner.client.get("/api/v1/auth/me");
    const realUserId = meRes.body.data.user.id;

    const spoofed = await signAccessTokenRaw({
      sub: realUserId,
      role: "BUSINESS_OWNER",
      businessId: b.business.id, // forged: claims to be Business B
    });
    const client = createApiClient();
    client.setCookie("df_access_token", spoofed);

    // Should still only see Business A's own order (the real DB-owned
    // tenant), never Business B's, and never error.
    const res = await client.get(`/api/v1/orders/${a.order.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.order.id).toBe(a.order.id);
  });

  it("a Super Admin suspending a business immediately cuts off that business's already-logged-in owner", async () => {
    const owner = await registerBusiness();
    const beforeRes = await owner.client.get("/api/v1/auth/me");
    expect(beforeRes.status).toBe(200);

    const adminEmail = `super.${Date.now()}@platform.test`;
    const adminPassword = "SuperAdminPass123";
    await createSuperAdminDirect({
      name: "Root Admin",
      email: adminEmail,
      password: adminPassword,
    });
    const { client: adminClient, res: adminLoginRes } = await loginAs(
      adminEmail,
      adminPassword
    );
    expect(adminLoginRes.status).toBe(200);

    const suspendRes = await adminClient.patch(
      `/api/v1/super-admin/businesses/${owner.business.id}/status`,
      { status: "SUSPENDED", reason: "security test" }
    );
    expect(suspendRes.status).toBe(200);

    const afterRes = await owner.client.get("/api/v1/auth/me");
    expect(afterRes.status).toBe(401);
  });
});
