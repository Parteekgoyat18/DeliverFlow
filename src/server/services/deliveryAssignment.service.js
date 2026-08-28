import mongoose from "mongoose";
import { connectToDatabase, withOptionalTransaction } from "@/server/config/db";
import { Order, Delivery, DeliveryStaff } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ConflictError, ValidationError } from "@/server/errors/AppError";
import { DELIVERY_STAFF_STATUS } from "@/server/constants/deliveryStaffStatus";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import {
  changeOrderStatus,
  loadAssignableStaff,
} from "@/server/services/orderStateMachine.service";
import { getOrder } from "@/server/services/order.service";
import { getBusinessConfig } from "@/server/services/business.service";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

// Orders with a delivery executive actively in possession of the order —
// mirrors the same set already defined in dashboard.service.js /
// deliveryStaff.service.js.
const ACTIVE_ORDER_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
];

async function findTenantOrder(tenantId, orderId) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new NotFoundError("Order not found");
  }
  const order = await Order.findOne({ _id: orderId, businessId: tenantId });
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  return order;
}

/**
 * Single entry point for Delivery Assignment, covering both cases the
 * feature asks for:
 *  - PENDING order -> first assignment: delegated to changeOrderStatus so
 *    orderStateMachine.service.js stays the only place Order.status is
 *    ever written (PROGRESS.md architecture #8) — this is what actually
 *    performs the PENDING -> ASSIGNED transition.
 *  - ASSIGNED order -> reassignment: status doesn't change (still
 *    ASSIGNED), only the executive on the order changes, so it's handled
 *    directly here as a plain field swap, re-validated inside its own
 *    transaction against a race with a concurrent status change.
 * Any other order status (already out for delivery, delivered, cancelled,
 * …) is refused outright — that's the "eligible order" boundary.
 */
export async function assignDeliveryStaff(user, orderId, deliveryStaffId, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrder(tenantId, orderId);

  if (order.status === ORDER_STATUS.PENDING) {
    const result = await changeOrderStatus(
      user,
      orderId,
      { toStatus: ORDER_STATUS.ASSIGNED, deliveryStaffId },
      meta
    );
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.DELIVERY_ASSIGNED,
      entityType: AUDIT_ENTITY_TYPE.DELIVERY,
      entityId: order.deliveryId,
      entityLabel: order.orderNumber,
      businessId: tenantId,
      newState: { deliveryStaffId },
      meta,
    });
    return result;
  }

  if (order.status !== ORDER_STATUS.ASSIGNED) {
    throw new ConflictError(
      `Cannot assign a delivery executive to an order that is ${order.status}`,
      "ORDER_NOT_ASSIGNABLE"
    );
  }

  await withOptionalTransaction(async (session) => {
    const current = await Order.findOne({ _id: orderId, businessId: tenantId }).session(
      session
    );
    if (!current) {
      throw new NotFoundError("Order not found");
    }
    if (current.status !== ORDER_STATUS.ASSIGNED) {
      throw new ConflictError(
        `This order's status changed since you last viewed it (now ${current.status}) — refresh and try again`,
        "STALE_STATUS"
      );
    }

    const staff = await loadAssignableStaff(tenantId, deliveryStaffId, session);
    const previousDeliveryStaffId = current.deliveryStaffId;

    current.deliveryStaffId = staff._id;
    await current.save({ session });

    const delivery = await Delivery.findOne({
      _id: current.deliveryId,
      businessId: tenantId,
    }).session(session);
    if (delivery) {
      delivery.assignedStaffId = staff._id;
      delivery.assignedBy = user._id;
      delivery.assignedAt = new Date();
      await delivery.save({ session });
    }

    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.DELIVERY_REASSIGNED,
      entityType: AUDIT_ENTITY_TYPE.DELIVERY,
      entityId: current.deliveryId,
      entityLabel: current.orderNumber,
      businessId: tenantId,
      previousState: {
        deliveryStaffId: previousDeliveryStaffId ? String(previousDeliveryStaffId) : null,
      },
      newState: { deliveryStaffId: String(staff._id) },
      meta,
      session,
    });
  });

  return getOrder(user, orderId);
}

/**
 * Business Owner/Manager retrying a DELIVERY_ATTEMPTED order — Delivery
 * Attempt & Retry Management's "schedule retry" and "reassign delivery
 * executive" actions, unified into one function since they're the same
 * underlying move (DELIVERY_ATTEMPTED -> ASSIGNED with a specific
 * executive) differing only in whether a new deliveryStaffId is supplied.
 * Delegates the actual transition to changeOrderStatus exactly like
 * assignDeliveryStaff's PENDING branch above, so this stays the only place
 * that composes a status change with staff assignment outside
 * orderStateMachine.service.js itself.
 */
export async function retryDelivery(
  user,
  orderId,
  { deliveryStaffId, scheduledAt, note },
  meta
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrder(tenantId, orderId);

  if (order.status !== ORDER_STATUS.DELIVERY_ATTEMPTED) {
    throw new ConflictError(
      `Cannot retry a delivery that is ${order.status}`,
      "ORDER_NOT_RETRYABLE"
    );
  }

  const delivery = await Delivery.findOne({
    _id: order.deliveryId,
    businessId: tenantId,
  });
  const targetStaffId = deliveryStaffId ?? delivery?.assignedStaffId;
  if (!targetStaffId) {
    throw new ValidationError("Select a delivery executive to retry this delivery");
  }

  // Order Settings' "retry rules" (Business Settings — maxRetryAttempts,
  // null = unlimited). delivery.attemptsCount already reflects the attempt
  // that just failed (incremented by orderStateMachine.service.js's
  // changeOrderStatus on the DELIVERY_ATTEMPTED transition), so this is the
  // count of attempts made so far, not "attempts remaining." The order isn't
  // stuck once the limit is hit — it can still be cancelled, just not retried.
  const { orderSettings } = await getBusinessConfig(tenantId);
  if (
    orderSettings.maxRetryAttempts != null &&
    delivery.attemptsCount >= orderSettings.maxRetryAttempts
  ) {
    throw new ConflictError(
      `This order has reached its retry limit (${orderSettings.maxRetryAttempts} attempts) — cancel it instead`,
      "RETRY_LIMIT_EXCEEDED"
    );
  }

  const previousStaffId = delivery.assignedStaffId;

  const updated = await changeOrderStatus(
    user,
    orderId,
    {
      toStatus: ORDER_STATUS.ASSIGNED,
      expectedStatus: ORDER_STATUS.DELIVERY_ATTEMPTED,
      deliveryStaffId: String(targetStaffId),
      note,
    },
    meta
  );

  // Always recorded, even when the target executive is the same one
  // (a plain "schedule retry") — this is still a real (re)assignment
  // decision by the manager, worth its own entry alongside the
  // ORDER_STATUS_CHANGED changeOrderStatus already wrote.
  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.DELIVERY_REASSIGNED,
    entityType: AUDIT_ENTITY_TYPE.DELIVERY,
    entityId: order.deliveryId,
    entityLabel: order.orderNumber,
    businessId: tenantId,
    previousState: { deliveryStaffId: previousStaffId ? String(previousStaffId) : null },
    newState: { deliveryStaffId: String(targetStaffId) },
    metadata: { isRetry: true, scheduledAt: scheduledAt ?? null },
    meta,
  });

  if (scheduledAt) {
    await Delivery.updateOne(
      { _id: order.deliveryId, businessId: tenantId },
      { $set: { scheduledRetryAt: scheduledAt } }
    );
    return getOrder(user, orderId);
  }

  return updated;
}

/**
 * ACTIVE delivery executives with their current availability and active-
 * delivery load, for the assignment picker (Manager view: "Available
 * delivery executives" / "Active delivery count"). Inactive/suspended staff
 * are never eligible, so they're excluded here rather than merely hidden by
 * the UI. Sorted least-busy-first so managers naturally load-balance.
 */
export async function listAvailableDeliveryExecutives(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);

  const staff = await DeliveryStaff.find({
    businessId: tenantId,
    status: DELIVERY_STAFF_STATUS.ACTIVE,
  }).populate("userId");
  const eligible = staff.filter((s) => s.userId);
  const staffIds = eligible.map((s) => s._id);

  const counts = staffIds.length
    ? await Order.aggregate([
        {
          $match: {
            businessId: new mongoose.Types.ObjectId(tenantId),
            deliveryStaffId: { $in: staffIds },
            status: { $in: ACTIVE_ORDER_STATUSES },
          },
        },
        { $group: { _id: "$deliveryStaffId", count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  const deliveryExecutives = eligible.map((s) => ({
    id: String(s._id),
    name: s.userId.name,
    phone: s.userId.phone ?? null,
    employeeCode: s.employeeCode,
    availability: s.availability,
    activeDeliveryCount: countMap.get(String(s._id)) ?? 0,
  }));

  deliveryExecutives.sort(
    (a, b) =>
      a.activeDeliveryCount - b.activeDeliveryCount || a.name.localeCompare(b.name)
  );

  return { deliveryExecutives };
}
