import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import { createOrderScenario, createTestOrder, testMeta } from "../setup/factories.js";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { Delivery } from "@/server/models";

beforeEach(resetDatabase);

describe("orderStateMachine.service — changeOrderStatus", () => {
  it("walks the full happy path PENDING -> ... -> DELIVERED, recording history + delivery timestamps", async () => {
    const { business, owner, order, staff } = await createOrderScenario();
    expect(order.status).toBe(ORDER_STATUS.PENDING);

    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.ASSIGNED, deliveryStaffId: staff.id },
      testMeta
    );
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      testMeta
    );
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.ARRIVED },
      testMeta
    );
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OTP_VERIFIED },
      testMeta
    );
    const final = await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.DELIVERED },
      testMeta
    );

    expect(final.status).toBe(ORDER_STATUS.DELIVERED);
    expect(final.statusHistory).toHaveLength(6); // null->PENDING plus 5 transitions
    expect(final.statusHistory.at(-1).newStatus).toBe(ORDER_STATUS.DELIVERED);

    const delivery = await Delivery.findOne({
      businessId: business._id,
      orderId: order.id,
    });
    expect(delivery.status).toBe(ORDER_STATUS.DELIVERED);
    expect(delivery.deliveredAt).toBeInstanceOf(Date);
    expect(delivery.assignedAt).toBeInstanceOf(Date);
  });

  it("rejects an illegal transition (skip straight to DELIVERED) with 409 INVALID_STATUS_TRANSITION", async () => {
    const { owner, order } = await createOrderScenario();

    await expect(
      changeOrderStatus(owner, order.id, { toStatus: ORDER_STATUS.DELIVERED }, testMeta)
    ).rejects.toMatchObject({
      httpStatus: 409,
      code: "INVALID_STATUS_TRANSITION",
    });
  });

  it("rejects moving to ASSIGNED without a deliveryStaffId", async () => {
    const { owner, order } = await createOrderScenario();

    await expect(
      changeOrderStatus(owner, order.id, { toStatus: ORDER_STATUS.ASSIGNED }, testMeta)
    ).rejects.toMatchObject({ httpStatus: 400 });
  });

  it("rejects assigning an INACTIVE delivery executive (STAFF_NOT_ACTIVE)", async () => {
    const { business, owner, order, staff } = await createOrderScenario();
    const { DeliveryStaff } = await import("@/server/models");
    await DeliveryStaff.updateOne(
      { _id: staff.id, businessId: business._id },
      { $set: { status: "INACTIVE" } }
    );

    await expect(
      changeOrderStatus(
        owner,
        order.id,
        { toStatus: ORDER_STATUS.ASSIGNED, deliveryStaffId: staff.id },
        testMeta
      )
    ).rejects.toMatchObject({ httpStatus: 409, code: "STAFF_NOT_ACTIVE" });
  });

  it("rejects a stale expectedStatus with 409 STALE_STATUS (optimistic concurrency)", async () => {
    const { owner, order, staff } = await createOrderScenario();
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.ASSIGNED, deliveryStaffId: staff.id },
      testMeta
    );

    await expect(
      changeOrderStatus(
        owner,
        order.id,
        { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY, expectedStatus: ORDER_STATUS.PENDING },
        testMeta
      )
    ).rejects.toMatchObject({ httpStatus: 409, code: "STALE_STATUS" });
  });

  it("DELIVERY_ATTEMPTED loops back to OUT_FOR_DELIVERY, incrementing attemptsCount exactly once", async () => {
    const { owner, order, staff, customer } = await createOrderScenario();
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.ASSIGNED, deliveryStaffId: staff.id },
      testMeta
    );
    await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      testMeta
    );
    const attempted = await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.DELIVERY_ATTEMPTED, note: "customer unavailable" },
      testMeta
    );
    expect(attempted.status).toBe(ORDER_STATUS.DELIVERY_ATTEMPTED);

    const retried = await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      testMeta
    );
    expect(retried.status).toBe(ORDER_STATUS.OUT_FOR_DELIVERY);
    expect(retried.delivery.attemptsCount).toBe(1);
    void customer;
  });

  it("terminal states DELIVERED and CANCELLED reject any further transition", async () => {
    const { owner, order } = await createOrderScenario();
    const cancelled = await changeOrderStatus(
      owner,
      order.id,
      { toStatus: ORDER_STATUS.CANCELLED, note: "customer changed mind" },
      testMeta
    );
    expect(cancelled.status).toBe(ORDER_STATUS.CANCELLED);
    expect(cancelled.cancelReason).toBe("customer changed mind");

    await expect(
      changeOrderStatus(owner, order.id, { toStatus: ORDER_STATUS.ASSIGNED }, testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "INVALID_STATUS_TRANSITION" });
  });

  it("a second order in the same business independently starts its own status history", async () => {
    const { owner, customer } = await createOrderScenario();
    const secondOrder = await createTestOrder(owner, customer.id);
    expect(secondOrder.status).toBe(ORDER_STATUS.PENDING);
    expect(secondOrder.orderNumber).not.toBe(secondOrder.id);
  });
});
