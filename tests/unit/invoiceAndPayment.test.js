import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import { createOrderScenario, testMeta } from "../setup/factories.js";
import { assignDeliveryStaff } from "@/server/services/deliveryAssignment.service";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import {
  generateInvoiceForOrder,
  syncInvoiceStatusOnPayment,
} from "@/server/services/invoice.service";
import { recordCodCollection } from "@/server/services/payment.service";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import { PAYMENT_METHOD } from "@/server/constants/paymentMethod";
import { INVOICE_STATUS } from "@/server/constants/invoiceStatus";
import { Invoice, Order, Payment } from "@/server/models";

beforeEach(resetDatabase);

async function deliverOrder(scenario) {
  const { owner, order, staff } = scenario;
  await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
  await changeOrderStatus(
    owner,
    order.id,
    { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
    testMeta
  );
  await changeOrderStatus(owner, order.id, { toStatus: ORDER_STATUS.ARRIVED }, testMeta);
  await changeOrderStatus(
    owner,
    order.id,
    { toStatus: ORDER_STATUS.OTP_VERIFIED },
    testMeta
  );
  return changeOrderStatus(
    owner,
    order.id,
    { toStatus: ORDER_STATUS.DELIVERED },
    testMeta
  );
}

describe("invoice.service — generateInvoiceForOrder", () => {
  it("is automatically generated the moment an order reaches DELIVERED (called from changeOrderStatus)", async () => {
    const scenario = await createOrderScenario();
    await deliverOrder(scenario);

    const invoice = await Invoice.findOne({
      businessId: scenario.business._id,
      orderId: scenario.order.id,
    });
    expect(invoice).not.toBeNull();
    expect(invoice.status).toBe(INVOICE_STATUS.ISSUED);
    expect(invoice.totalAmount).toBe(scenario.order.totalAmount);
  });

  it("refuses to generate for an order that isn't DELIVERED yet", async () => {
    const { business, owner, order } = await createOrderScenario();
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });

    const result = await generateInvoiceForOrder(
      String(business._id),
      orderDoc,
      owner,
      testMeta
    );
    expect(result).toBeNull();
    const invoice = await Invoice.findOne({
      businessId: business._id,
      orderId: order.id,
    });
    expect(invoice).toBeNull();
  });

  it("is idempotent — a second call for the same order returns the existing invoice, not a duplicate", async () => {
    const scenario = await createOrderScenario();
    await deliverOrder(scenario);
    const { business, order, owner } = scenario;
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });

    const again = await generateInvoiceForOrder(
      String(business._id),
      orderDoc,
      owner,
      testMeta
    );
    const all = await Invoice.find({ businessId: business._id, orderId: order.id });

    expect(all).toHaveLength(1);
    expect(String(again._id)).toBe(String(all[0]._id));
  });

  it("snapshots amounts from the order rather than referencing it live", async () => {
    const scenario = await createOrderScenario();
    const delivered = await deliverOrder(scenario);
    const invoice = await Invoice.findOne({
      businessId: scenario.business._id,
      orderId: scenario.order.id,
    });

    expect(invoice.subtotal).toBe(delivered.subtotal);
    expect(invoice.deliveryFee).toBe(delivered.deliveryFee);
    expect(invoice.totalAmount).toBe(delivered.totalAmount);
    // Mutating the order after the fact must never retroactively change the
    // already-issued invoice — a financial record, not a live view.
    await Order.updateOne(
      { _id: scenario.order.id, businessId: scenario.business._id },
      { $set: { totalAmount: 999999 } }
    );
    const invoiceAfter = await Invoice.findOne({
      _id: invoice._id,
      businessId: scenario.business._id,
    });
    expect(invoiceAfter.totalAmount).toBe(delivered.totalAmount);
  });
});

describe("invoice.service — syncInvoiceStatusOnPayment", () => {
  it("moves an ISSUED invoice to PAID when its payment settles", async () => {
    const scenario = await createOrderScenario();
    await deliverOrder(scenario);
    const { business, order } = scenario;

    await syncInvoiceStatusOnPayment(String(business._id), order.id, PAYMENT_STATUS.PAID);

    const invoice = await Invoice.findOne({
      businessId: business._id,
      orderId: order.id,
    });
    expect(invoice.status).toBe(INVOICE_STATUS.PAID);
  });

  it("moves a PAID invoice to REFUNDED, but never skips straight from ISSUED to REFUNDED", async () => {
    const scenario = await createOrderScenario();
    await deliverOrder(scenario);
    const { business, order } = scenario;

    // Still ISSUED — a REFUNDED payment status shouldn't touch it.
    await syncInvoiceStatusOnPayment(
      String(business._id),
      order.id,
      PAYMENT_STATUS.REFUNDED
    );
    let invoice = await Invoice.findOne({ businessId: business._id, orderId: order.id });
    expect(invoice.status).toBe(INVOICE_STATUS.ISSUED);

    await syncInvoiceStatusOnPayment(String(business._id), order.id, PAYMENT_STATUS.PAID);
    await syncInvoiceStatusOnPayment(
      String(business._id),
      order.id,
      PAYMENT_STATUS.REFUNDED
    );
    invoice = await Invoice.findOne({ businessId: business._id, orderId: order.id });
    expect(invoice.status).toBe(INVOICE_STATUS.REFUNDED);
  });

  it("never throws even when no invoice exists yet (best-effort, same posture as notifications)", async () => {
    const { business, order } = await createOrderScenario();
    await expect(
      syncInvoiceStatusOnPayment(String(business._id), order.id, PAYMENT_STATUS.PAID)
    ).resolves.toBeUndefined();
  });
});

describe("payment.service — recordCodCollection", () => {
  it("marks the COD payment PAID and records the collected amount + collector", async () => {
    const { business, owner, order, executiveUser } = await createOrderScenario({
      order: { paymentMethod: PAYMENT_METHOD.COD },
    });
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });

    const payment = await recordCodCollection(String(business._id), orderDoc, {
      collectedAmount: order.totalAmount,
      collectedByUserId: executiveUser._id,
      actor: executiveUser,
      meta: testMeta,
    });

    expect(payment.status).toBe(PAYMENT_STATUS.PAID);
    expect(payment.cod.collectedAmount).toBe(order.totalAmount);
    expect(payment.cod.collectedBy.toString()).toBe(String(executiveUser._id));
    void owner;
  });

  it("refuses to collect twice for the same order (ALREADY_COLLECTED)", async () => {
    const { business, order, executiveUser } = await createOrderScenario({
      order: { paymentMethod: PAYMENT_METHOD.COD },
    });
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });
    const collect = () =>
      recordCodCollection(String(business._id), orderDoc, {
        collectedAmount: order.totalAmount,
        collectedByUserId: executiveUser._id,
        actor: executiveUser,
        meta: testMeta,
      });

    await collect();
    await expect(collect()).rejects.toMatchObject({
      httpStatus: 409,
      code: "ALREADY_COLLECTED",
    });
  });

  it("refuses to record a COD collection against an ONLINE-method order (NOT_COD_PAYMENT)", async () => {
    const { business, order, executiveUser } = await createOrderScenario({
      order: { paymentMethod: PAYMENT_METHOD.ONLINE },
    });
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });

    await expect(
      recordCodCollection(String(business._id), orderDoc, {
        collectedAmount: order.totalAmount,
        collectedByUserId: executiveUser._id,
        actor: executiveUser,
        meta: testMeta,
      })
    ).rejects.toMatchObject({ httpStatus: 409, code: "NOT_COD_PAYMENT" });
  });

  it("keeps the order total untouched regardless of the collected amount reported (over/under collection)", async () => {
    const { business, order, executiveUser } = await createOrderScenario({
      order: { paymentMethod: PAYMENT_METHOD.COD },
    });
    const orderDoc = await Order.findOne({ _id: order.id, businessId: business._id });
    const shortAmount = order.totalAmount - 10;

    const payment = await recordCodCollection(String(business._id), orderDoc, {
      collectedAmount: shortAmount,
      collectedByUserId: executiveUser._id,
      actor: executiveUser,
      meta: testMeta,
    });

    expect(payment.cod.expectedAmount).toBe(order.totalAmount);
    expect(payment.cod.collectedAmount).toBe(shortAmount);
    const orderAfter = await Order.findOne({ _id: order.id, businessId: business._id });
    expect(orderAfter.totalAmount).toBe(order.totalAmount);
  });
});

describe("payment.service — Payment model defaults", () => {
  it("a freshly created order's payment starts PENDING for the exact order total", async () => {
    const { business, order } = await createOrderScenario();
    const payment = await Payment.findOne({
      businessId: business._id,
      orderId: order.id,
    });
    expect(payment.status).toBe(PAYMENT_STATUS.PENDING);
    expect(payment.amount).toBe(order.totalAmount);
  });
});
