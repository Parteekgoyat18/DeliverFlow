import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import {
  createOrderScenario,
  createTestDeliveryExecutive,
  testMeta,
} from "../setup/factories.js";
import {
  assignDeliveryStaff,
  retryDelivery,
  listAvailableDeliveryExecutives,
} from "@/server/services/deliveryAssignment.service";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { Business } from "@/server/models";

beforeEach(resetDatabase);

describe("deliveryAssignment.service — assignDeliveryStaff", () => {
  it("delegates a PENDING order's first assignment through the state machine (PENDING -> ASSIGNED)", async () => {
    const { owner, order, staff } = await createOrderScenario();

    const result = await assignDeliveryStaff(owner, order.id, staff.id, testMeta);

    expect(result.status).toBe(ORDER_STATUS.ASSIGNED);
    expect(result.deliveryStaff.id).toBe(staff.id);
  });

  it("reassigns an already-ASSIGNED order to a different executive without changing status", async () => {
    const { owner, order, staff } = await createOrderScenario();
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    const { staff: secondStaff } = await createTestDeliveryExecutive(owner);

    const result = await assignDeliveryStaff(owner, order.id, secondStaff.id, testMeta);

    expect(result.status).toBe(ORDER_STATUS.ASSIGNED);
    expect(result.deliveryStaff.id).toBe(secondStaff.id);
  });

  it("refuses to assign an order that is already out for delivery (ORDER_NOT_ASSIGNABLE)", async () => {
    const { owner, order, staff } = await createOrderScenario();
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      testMeta
    );

    await expect(
      assignDeliveryStaff(owner, order.id, staff.id, testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "ORDER_NOT_ASSIGNABLE" });
  });

  it("refuses to assign a cancelled order", async () => {
    const { owner, order, staff } = await createOrderScenario();
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.CANCELLED },
      testMeta
    );

    await expect(
      assignDeliveryStaff(owner, order.id, staff.id, testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "ORDER_NOT_ASSIGNABLE" });
  });

  it("refuses assignment to a staff id from another business (404, existence not leaked)", async () => {
    const { owner, order } = await createOrderScenario();
    const otherScenario = await createOrderScenario();

    await expect(
      assignDeliveryStaff(owner, order.id, otherScenario.staff.id, testMeta)
    ).rejects.toMatchObject({ httpStatus: 404 });
  });
});

describe("deliveryAssignment.service — retryDelivery", () => {
  async function driveToAttempted({ owner, order, staff }) {
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      testMeta
    );
    return changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.DELIVERY_ATTEMPTED, note: "customer unavailable" },
      testMeta
    );
  }

  it("refuses to retry an order that is not DELIVERY_ATTEMPTED", async () => {
    const scenario = await createOrderScenario();

    await expect(
      retryDelivery(scenario.owner, scenario.order.id, {}, testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "ORDER_NOT_RETRYABLE" });
  });

  it("re-dispatches the same executive back to ASSIGNED when no deliveryStaffId is given", async () => {
    const scenario = await createOrderScenario();
    await driveToAttempted(scenario);

    const result = await retryDelivery(scenario.owner, scenario.order.id, {}, testMeta);

    expect(result.status).toBe(ORDER_STATUS.ASSIGNED);
    expect(result.deliveryStaff.id).toBe(scenario.staff.id);
  });

  it("enforces Business Settings' maxRetryAttempts (RETRY_LIMIT_EXCEEDED)", async () => {
    const scenario = await createOrderScenario();
    await Business.updateOne(
      { _id: scenario.business._id },
      { $set: { "orderSettings.maxRetryAttempts": 1 } }
    );
    await driveToAttempted(scenario);

    await expect(
      retryDelivery(scenario.owner, scenario.order.id, {}, testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "RETRY_LIMIT_EXCEEDED" });
  });

  it("sets Delivery.scheduledRetryAt without immediately flipping status when scheduledAt is given", async () => {
    const scenario = await createOrderScenario();
    await driveToAttempted(scenario);
    const scheduledAt = new Date(Date.now() + 60 * 60 * 1000);

    const result = await retryDelivery(
      scenario.owner,
      scenario.order.id,
      { scheduledAt },
      testMeta
    );

    expect(result.status).toBe(ORDER_STATUS.ASSIGNED);
    expect(new Date(result.delivery.scheduledRetryAt).getTime()).toBe(
      scheduledAt.getTime()
    );
  });
});

describe("deliveryAssignment.service — listAvailableDeliveryExecutives", () => {
  it("only lists ACTIVE staff and sorts least-busy-first", async () => {
    const { owner, customer } = await createOrderScenario();
    const { staff: busyStaff } = await createTestDeliveryExecutive(owner, {
      name: "Busy Bob",
    });
    const { staff: freeStaff } = await createTestDeliveryExecutive(owner, {
      name: "Free Fran",
    });
    const { staff: inactiveStaff } = await createTestDeliveryExecutive(owner, {
      name: "Inactive Ivan",
    });
    const { DeliveryStaff } = await import("@/server/models");
    await DeliveryStaff.updateOne(
      { _id: inactiveStaff.id, businessId: owner.businessId },
      { $set: { status: "INACTIVE" } }
    );

    const { createTestOrder } = await import("../setup/factories.js");
    const busyOrder = await createTestOrder(owner, customer.id);
    await assignDeliveryStaff(owner, busyOrder.id, busyStaff.id, testMeta);

    const { deliveryExecutives } = await listAvailableDeliveryExecutives(owner);

    const ids = deliveryExecutives.map((e) => e.id);
    expect(ids).toContain(freeStaff.id);
    expect(ids).toContain(busyStaff.id);
    expect(ids).not.toContain(inactiveStaff.id);
    expect(deliveryExecutives[0].id).toBe(freeStaff.id);
    expect(deliveryExecutives[0].activeDeliveryCount).toBe(0);
    const busyEntry = deliveryExecutives.find((e) => e.id === busyStaff.id);
    expect(busyEntry.activeDeliveryCount).toBe(1);
  });
});
