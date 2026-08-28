import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import { createTestBusiness, createTestManager } from "../setup/factories.js";
import { authorizeRoles } from "@/server/middleware/authorizeRoles";
import { assertStaffPermission } from "@/server/services/business.service";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { Business } from "@/server/models";

beforeEach(resetDatabase);

describe("authorizeRoles — frontend never gets a say", () => {
  it("passes silently when the user's role is in the allowed list", () => {
    expect(() =>
      authorizeRoles(
        { role: ROLES.BUSINESS_OWNER },
        ROLES.BUSINESS_OWNER,
        ROLES.BUSINESS_MANAGER
      )
    ).not.toThrow();
  });

  it("throws ForbiddenError (403) for a role outside the allowed list", () => {
    expect.assertions(2);
    try {
      authorizeRoles({ role: ROLES.DELIVERY_EXECUTIVE }, ROLES.BUSINESS_OWNER);
    } catch (error) {
      expect(error.httpStatus).toBe(403);
      expect(error.code).toBe("FORBIDDEN");
    }
  });

  it("throws for a role that isn't even a real enum value (defense in depth)", () => {
    expect(() =>
      authorizeRoles({ role: "NOT_A_REAL_ROLE" }, ROLES.BUSINESS_OWNER)
    ).toThrow();
  });
});

describe("assertStaffPermission — Staff Permissions enforcement", () => {
  it("Business Owner always passes, without even reading the business document", async () => {
    const { business, owner } = await createTestBusiness();
    await Business.deleteOne({ _id: business._id }); // if this were read, it would 404/throw

    await expect(
      assertStaffPermission(owner, STAFF_PERMISSION.MANAGE_ORDERS)
    ).resolves.toBeUndefined();
  });

  it("a Manager passes when the Owner has granted the permission", async () => {
    const { business } = await createTestBusiness();
    const manager = await createTestManager(business);
    await Business.updateOne(
      { _id: business._id },
      { $set: { "staffPermissions.manageOrders": true } }
    );

    await expect(
      assertStaffPermission(manager, STAFF_PERMISSION.MANAGE_ORDERS)
    ).resolves.toBeUndefined();
  });

  it("a Manager is refused (403) when the Owner has revoked the permission", async () => {
    const { business } = await createTestBusiness();
    const manager = await createTestManager(business);
    await Business.updateOne(
      { _id: business._id },
      { $set: { "staffPermissions.manageOrders": false } }
    );

    await expect(
      assertStaffPermission(manager, STAFF_PERMISSION.MANAGE_ORDERS)
    ).rejects.toMatchObject({ httpStatus: 403 });
  });

  it("one revoked permission does not affect a different, still-granted permission", async () => {
    const { business } = await createTestBusiness();
    const manager = await createTestManager(business);
    await Business.updateOne(
      { _id: business._id },
      {
        $set: {
          "staffPermissions.manageOrders": false,
          "staffPermissions.viewAnalytics": true,
        },
      }
    );

    await expect(
      assertStaffPermission(manager, STAFF_PERMISSION.MANAGE_ORDERS)
    ).rejects.toMatchObject({ httpStatus: 403 });
    await expect(
      assertStaffPermission(manager, STAFF_PERMISSION.VIEW_ANALYTICS)
    ).resolves.toBeUndefined();
  });
});
