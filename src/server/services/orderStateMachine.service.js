import mongoose from "mongoose";
import { connectToDatabase, withOptionalTransaction } from "@/server/config/db";
import { Order, Delivery, DeliveryStaff, OrderStatusHistory } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ConflictError, ValidationError } from "@/server/errors/AppError";
import { ORDER_STATUS, ORDER_STATUS_TRANSITIONS } from "@/server/constants/orderStatus";
import { DELIVERY_STAFF_STATUS } from "@/server/constants/deliveryStaffStatus";
import { getOrder } from "@/server/services/order.service";
import { notifyOrderStatusChange } from "@/server/services/notification.service";
import { generateInvoiceForOrder } from "@/server/services/invoice.service";
import { getBusinessConfig } from "@/server/services/business.service";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

// Statuses meaning "a delivery executive has already been dispatched" —
// Order Settings' "disallow cancellation after dispatch" rule refuses
// cancellation once the order is in any of these.
const DISPATCHED_STATUSES = [
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
  ORDER_STATUS.DELIVERY_ATTEMPTED,
];

/**
 * Order Settings' cancellation rules (Business Settings — "Cancellation
 * rules") — checked here, inside the single gate every status change passes
 * through, so both the generic `/orders/:id/status` endpoint and the
 * Delivery Attempt & Retry flow's plain "cancel" transition obey the same
 * business-configured policy. `cancellationWindowMinutes: null` and
 * `disallowCancellationAfterDispatch: false` (the schema defaults) reproduce
 * this app's original unrestricted-cancellation behavior exactly.
 */
function assertCancellationAllowed(order, orderSettings) {
  if (
    orderSettings.disallowCancellationAfterDispatch &&
    DISPATCHED_STATUSES.includes(order.status)
  ) {
    throw new ConflictError(
      "This order can no longer be cancelled — a delivery executive has already been dispatched",
      "ORDER_NOT_CANCELLABLE"
    );
  }

  if (orderSettings.cancellationWindowMinutes != null) {
    const elapsedMinutes = (Date.now() - order.createdAt.getTime()) / 60_000;
    if (elapsedMinutes > orderSettings.cancellationWindowMinutes) {
      throw new ConflictError(
        `This order can no longer be cancelled — the ${orderSettings.cancellationWindowMinutes}-minute cancellation window has passed`,
        "ORDER_NOT_CANCELLABLE"
      );
    }
  }
}

// Denormalized onto Delivery alongside the status change it corresponds to
// (Delivery.model.js keeps these for fast operational queries without a
// join back through Order).
const DELIVERY_TIMESTAMP_FIELDS = {
  [ORDER_STATUS.ASSIGNED]: "assignedAt",
  [ORDER_STATUS.OUT_FOR_DELIVERY]: "outForDeliveryAt",
  [ORDER_STATUS.ARRIVED]: "arrivedAt",
  [ORDER_STATUS.DELIVERED]: "deliveredAt",
  [ORDER_STATUS.CANCELLED]: "cancelledAt",
};

/**
 * The single gate every order-status change must pass through — no other
 * function may write Order.status (PROGRESS.md architecture #8). Never
 * trusts the frontend's idea of what's legal; re-derives it from
 * ORDER_STATUS_TRANSITIONS every call.
 */
function assertValidTransition(fromStatus, toStatus) {
  const allowed = ORDER_STATUS_TRANSITIONS[fromStatus] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new ConflictError(
      `Cannot move an order from ${fromStatus} to ${toStatus}`,
      "INVALID_STATUS_TRANSITION"
    );
  }
}

async function findTenantOrder(tenantId, orderId, session) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new NotFoundError("Order not found");
  }
  const order = await Order.findOne({ _id: orderId, businessId: tenantId }).session(
    session
  );
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  return order;
}

/**
 * Shared eligibility gate for Delivery Assignment (both the first
 * PENDING -> ASSIGNED transition below and the plain-staff-swap
 * reassignment path in deliveryAssignment.service.js): the executive must
 * belong to this tenant and be ACTIVE — inactive/suspended staff or staff
 * from another business are both refused. Exported so deliveryAssignment
 * .service.js doesn't duplicate this check.
 */
export async function loadAssignableStaff(tenantId, deliveryStaffId, session) {
  if (!mongoose.isValidObjectId(deliveryStaffId)) {
    throw new NotFoundError("Delivery executive not found");
  }
  const staff = await DeliveryStaff.findOne({
    _id: deliveryStaffId,
    businessId: tenantId,
  }).session(session);
  if (!staff) {
    throw new NotFoundError("Delivery executive not found");
  }
  if (staff.status !== DELIVERY_STAFF_STATUS.ACTIVE) {
    throw new ConflictError(
      "Only active delivery executives can be assigned to orders",
      "STAFF_NOT_ACTIVE"
    );
  }
  return staff;
}

/**
 * Validates the transition, then atomically (same transaction, when
 * available) updates Order.status, keeps the denormalized Delivery.status +
 * timestamps in sync, and appends the immutable OrderStatusHistory entry —
 * every change recorded with previous status, new status, actor, and
 * timestamp, per this feature's hard requirement.
 */
export async function changeOrderStatus(
  user,
  orderId,
  { toStatus, expectedStatus, note, deliveryStaffId },
  meta
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  // Hoisted out of the transaction closure below so the final, mutated
  // document (status/deliveryStaffId already updated in-memory) is still
  // reachable afterward, for notifyOrderStatusChange.
  let order;

  await withOptionalTransaction(async (session) => {
    order = await findTenantOrder(tenantId, orderId, session);

    if (expectedStatus && order.status !== expectedStatus) {
      throw new ConflictError(
        `This order's status changed since you last viewed it (now ${order.status}) — refresh and try again`,
        "STALE_STATUS"
      );
    }

    assertValidTransition(order.status, toStatus);

    if (toStatus === ORDER_STATUS.CANCELLED) {
      const { orderSettings } = await getBusinessConfig(tenantId);
      assertCancellationAllowed(order, orderSettings);
    }

    // Moving to ASSIGNED always means assigning a specific eligible
    // executive — Delivery Assignment's hard requirement — so this is the
    // one transition that isn't a bare status flip. Validated + attached
    // atomically with the status change so an order can never end up
    // ASSIGNED without a real, active, same-tenant executive on it.
    let assignedStaff = null;
    if (toStatus === ORDER_STATUS.ASSIGNED) {
      if (!deliveryStaffId) {
        throw new ValidationError("deliveryStaffId is required to assign this order");
      }
      assignedStaff = await loadAssignableStaff(tenantId, deliveryStaffId, session);
    }

    const fromStatus = order.status;
    order.status = toStatus;
    if (toStatus === ORDER_STATUS.CANCELLED && note) {
      order.cancelReason = note;
    }
    if (assignedStaff) {
      order.deliveryStaffId = assignedStaff._id;
    }
    await order.save({ session });

    const delivery = await Delivery.findOne({
      _id: order.deliveryId,
      businessId: tenantId,
    }).session(session);
    if (delivery) {
      delivery.status = toStatus;
      const timestampField = DELIVERY_TIMESTAMP_FIELDS[toStatus];
      if (timestampField) delivery[timestampField] = new Date();
      if (toStatus === ORDER_STATUS.DELIVERY_ATTEMPTED) {
        delivery.attemptsCount += 1;
      }
      // A retry schedule is only meaningful while the order is genuinely
      // waiting on one — clear it the moment the order moves past that
      // (a fresh attempt supersedes it, cancellation moots it, and once
      // the executive actually starts out it's no longer "scheduled").
      if (
        delivery.scheduledRetryAt &&
        [
          ORDER_STATUS.OUT_FOR_DELIVERY,
          ORDER_STATUS.DELIVERY_ATTEMPTED,
          ORDER_STATUS.CANCELLED,
        ].includes(toStatus)
      ) {
        delivery.scheduledRetryAt = null;
      }
      if (assignedStaff) {
        delivery.assignedStaffId = assignedStaff._id;
        delivery.assignedBy = user._id;
      }
      await delivery.save({ session });
    }

    await OrderStatusHistory.create(
      [
        {
          businessId: tenantId,
          orderId: order._id,
          fromStatus,
          toStatus,
          changedBy: user._id,
          note,
        },
      ],
      { session }
    );

    // Written inside the same transaction as OrderStatusHistory — atomic
    // with the status change it documents. Cancellation gets its own more
    // specific action (this feature's explicit "Order cancelled" event,
    // distinct from "Order status changed") since a cancellation carries a
    // reason worth surfacing on its own in the audit log's action filter.
    await recordAuditEvent({
      actor: user,
      action:
        toStatus === ORDER_STATUS.CANCELLED
          ? AUDIT_ACTION.ORDER_CANCELLED
          : AUDIT_ACTION.ORDER_STATUS_CHANGED,
      entityType: AUDIT_ENTITY_TYPE.ORDER,
      entityId: order._id,
      entityLabel: order.orderNumber,
      businessId: tenantId,
      previousState: { status: fromStatus },
      newState: { status: toStatus },
      metadata: note ? { note } : undefined,
      meta,
      session,
    });
  });

  await notifyOrderStatusChange({ tenantId, order, toStatus, actorUserId: user._id });

  if (toStatus === ORDER_STATUS.DELIVERED) {
    // Best-effort, same posture as notifyOrderStatusChange above — a hiccup
    // generating the invoice must never fail (or roll back) a delivery that
    // has already physically happened and already committed.
    await generateInvoiceForOrder(tenantId, order, user, meta).catch((error) => {
      console.error("[orderStateMachine.service] generateInvoiceForOrder failed", error);
    });
  }

  return getOrder(user, orderId);
}
