import { describe, expect, it } from "vitest";
import { createApiClient } from "./helpers/apiClient.js";
import {
  registerBusiness,
  loginAs,
  uniqueEmail,
  uniquePhone,
  uniqueBusinessName,
  TEST_PASSWORD,
} from "./helpers/scenarios.js";

describe("POST /api/v1/auth/register-business", () => {
  it("creates a Business + Owner, sets session cookies, and returns the sanitized shape", async () => {
    const { client, res } = await (async () => {
      const client = createApiClient();
      const res = await client.post("/api/v1/auth/register-business", {
        businessName: uniqueBusinessName(),
        businessType: "BAKERY",
        name: "Priya Owner",
        email: uniqueEmail("owner"),
        password: TEST_PASSWORD,
        phone: uniquePhone(),
      });
      return { client, res };
    })();

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe("BUSINESS_OWNER");
    expect(res.body.data.business.businessType).toBe("BAKERY");
    expect(client.hasCookie("df_access_token")).toBe(true);
    expect(client.hasCookie("df_refresh_token")).toBe(true);
  });

  it("rejects a weak password with 400 VALIDATION_ERROR", async () => {
    const client = createApiClient();
    const res = await client.post("/api/v1/auth/register-business", {
      businessName: uniqueBusinessName(),
      name: "Weak Password Owner",
      email: uniqueEmail("owner"),
      password: "short",
      phone: uniquePhone(),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("gives two businesses with the same name distinct slugs (no collision)", async () => {
    const name = uniqueBusinessName("Twin Bakery");
    const first = await registerBusiness({ businessName: name });
    const second = await registerBusiness({ businessName: name });
    expect(first.business.slug).not.toBe(second.business.slug);
  });
});

describe("POST /api/v1/auth/register-customer", () => {
  it("registers a customer portal account against a business by slug", async () => {
    const owner = await registerBusiness();
    const client = createApiClient();
    const res = await client.post("/api/v1/auth/register-customer", {
      businessSlug: owner.business.slug,
      name: "Portal Customer",
      email: uniqueEmail("customer"),
      password: TEST_PASSWORD,
      phone: uniquePhone(),
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("CUSTOMER");
    expect(res.body.data.business.slug).toBe(owner.business.slug);
  });

  it("404s for an unknown business slug (no account enumeration)", async () => {
    const client = createApiClient();
    const res = await client.post("/api/v1/auth/register-customer", {
      businessSlug: "no-such-business-slug-ever",
      name: "Nobody",
      email: uniqueEmail("customer"),
      password: TEST_PASSWORD,
      phone: uniquePhone(),
    });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/v1/auth/login", () => {
  it("logs in with correct credentials and sets fresh session cookies", async () => {
    const owner = await registerBusiness();
    const { client, res } = await loginAs(owner.email, owner.password);

    expect(res.status).toBe(200);
    expect(res.body.data.disambiguationRequired).toBe(false);
    expect(res.body.data.user.email).toBe(owner.email);
    expect(client.hasCookie("df_access_token")).toBe(true);
  });

  it("rejects a wrong password with 401, generic message (no account-existence leak)", async () => {
    const owner = await registerBusiness();
    const { res } = await loginAs(owner.email, "TotallyWrongPass1");

    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/invalid email or password/i);
  });

  it("rejects a non-existent email with the SAME message as a wrong password (no enumeration)", async () => {
    const { res: wrongPasswordRes } = await (async () => {
      const owner = await registerBusiness();
      return loginAs(owner.email, "TotallyWrongPass1");
    })();
    const { res: noSuchAccountRes } = await loginAs(uniqueEmail("ghost"), "AnyPassword1");

    expect(noSuchAccountRes.status).toBe(401);
    expect(noSuchAccountRes.body.error.message).toBe(wrongPasswordRes.body.error.message);
  });

  it("requires disambiguation when the same email owns accounts at two businesses, then honors businessId", async () => {
    const email = uniqueEmail("multi-business-owner");
    const first = await registerBusiness({ email });
    const second = await registerBusiness({ email });

    const { res: ambiguous } = await loginAs(email, TEST_PASSWORD);
    expect(ambiguous.status).toBe(200);
    expect(ambiguous.body.data.disambiguationRequired).toBe(true);
    const ids = ambiguous.body.data.businesses.map((b) => b.id).sort();
    expect(ids).toEqual([first.business.id, second.business.id].sort());

    const { res: resolved } = await loginAs(email, TEST_PASSWORD, {
      businessId: second.business.id,
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.disambiguationRequired).toBe(false);
    expect(resolved.body.data.business.id).toBe(second.business.id);
  });
});

describe("GET /api/v1/auth/me", () => {
  it("returns the current session for an authenticated request", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.get("/api/v1/auth/me");
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(owner.email);
  });

  it("401s with no session cookie at all", async () => {
    const client = createApiClient();
    const res = await client.get("/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("clears the session so a subsequent /me is unauthenticated", async () => {
    const owner = await registerBusiness();
    const logoutRes = await owner.client.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);

    const meRes = await owner.client.get("/api/v1/auth/me");
    expect(meRes.status).toBe(401);
  });

  it("truly invalidates a captured pre-logout refresh token, not just the cookie", async () => {
    const owner = await registerBusiness();
    const capturedRefreshToken = owner.client.getCookie("df_refresh_token");
    expect(capturedRefreshToken).toBeTruthy();

    await owner.client.post("/api/v1/auth/logout");

    const attacker = createApiClient();
    attacker.setCookie("df_refresh_token", capturedRefreshToken);
    const refreshRes = await attacker.post("/api/v1/auth/refresh");
    expect(refreshRes.status).toBe(401);
  });
});

describe("POST /api/v1/auth/refresh", () => {
  it("issues a new access token from a valid refresh cookie", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.post("/api/v1/auth/refresh");
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(owner.email);
  });

  it("401s with no refresh cookie", async () => {
    const client = createApiClient();
    const res = await client.post("/api/v1/auth/refresh");
    expect(res.status).toBe(401);
  });
});
