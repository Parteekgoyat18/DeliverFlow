import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import { createOrderScenario, createTestBusiness } from "../setup/factories.js";
import { getTenantId } from "@/server/utils/tenant";
import { ROLES } from "@/server/constants/roles";
import { Order, Customer, User } from "@/server/models";

beforeEach(resetDatabase);

describe("tenant.js — getTenantId", () => {
  it("returns the user's own businessId (as a string) for tenant-scoped roles", async () => {
    const { owner } = await createTestBusiness();
    expect(getTenantId(owner)).toBe(String(owner.businessId));
  });

  it("returns null for SUPER_ADMIN, who has no single tenant", async () => {
    const superAdmin = await User.create({
      role: ROLES.SUPER_ADMIN,
      name: "Root Admin",
      email: "root@platform.test",
      passwordHash: "irrelevant-for-this-test",
    });
    expect(getTenantId(superAdmin)).toBeNull();
  });

  it("never derives a tenantId from anything other than user.businessId (no body/query override)", async () => {
    const { owner } = await createTestBusiness();
    const spoofed = { ...owner.toObject(), businessId: "not-a-real-id-from-client" };
    // getTenantId only reads .role/.businessId off whatever it's given — this
    // documents that callers MUST pass the DB-loaded user, not client input;
    // it can't defend against a caller doing the wrong thing, only against
    // deriving tenantId from anywhere else internally.
    expect(getTenantId(spoofed)).toBe("not-a-real-id-from-client");
  });
});

describe("tenantScope plugin — guards direct model queries", () => {
  it("throws when a tenant-scoped model is queried without businessId in the filter", async () => {
    await expect(Order.find({})).rejects.toThrow(/businessId filter/);
    await expect(Customer.findOne({ name: "anyone" })).rejects.toThrow(
      /businessId filter/
    );
  });

  it("throws on an aggregate whose first stage isn't a $match on businessId", async () => {
    await expect(Order.aggregate([{ $group: { _id: "$status" } }])).rejects.toThrow(
      /businessId/
    );
  });

  it("allows queries that do include businessId, and only returns that tenant's documents", async () => {
    const a = await createOrderScenario();
    const b = await createOrderScenario();

    const aOrders = await Order.find({ businessId: a.business._id });
    const bOrders = await Order.find({ businessId: b.business._id });

    expect(aOrders).toHaveLength(1);
    expect(bOrders).toHaveLength(1);
    expect(String(aOrders[0]._id)).not.toBe(String(bOrders[0]._id));
  });

  it("a same-id lookup scoped to the WRONG business finds nothing (cross-tenant read returns empty, not the other tenant's doc)", async () => {
    const a = await createOrderScenario();
    const b = await createOrderScenario();

    const crossTenantHit = await Order.findOne({
      _id: a.order.id,
      businessId: b.business._id,
    });
    expect(crossTenantHit).toBeNull();
  });

  it("User has no tenantScope plugin (app-layer isolation only) — documented, not a bug", async () => {
    // Confirms the codebase's own stated design (PROGRESS.md): User is
    // excluded from tenantScope because auth must be able to look a user up
    // by email before a tenant is known. A query without businessId must NOT
    // throw here, unlike every tenant-scoped model above.
    await expect(User.find({})).resolves.toBeInstanceOf(Array);
  });
});
