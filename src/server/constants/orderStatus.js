export const ORDER_STATUS = Object.freeze({
  PENDING: "PENDING",
  ASSIGNED: "ASSIGNED",
  OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
  ARRIVED: "ARRIVED",
  OTP_VERIFIED: "OTP_VERIFIED",
  DELIVERED: "DELIVERED",
  DELIVERY_ATTEMPTED: "DELIVERY_ATTEMPTED",
  CANCELLED: "CANCELLED",
});

export const ORDER_STATUS_VALUES = Object.values(ORDER_STATUS);

/**
 * Single source of truth for legal order-status transitions (PROGRESS.md
 * architecture decision #8). Enforcement lives in orderStateMachine.service.js
 * — this map is also mirrored client-side (lib/orderStatus.js) purely for UX
 * (only offering legal buttons); the backend re-validates independently and
 * is the only thing that can actually be trusted.
 *
 * DELIVERY_ATTEMPTED loops back to OUT_FOR_DELIVERY rather than through a
 * separate RETRY status — a failed attempt just means the executive goes
 * out again, and this task's spec lists exactly 8 statuses with no RETRY.
 *
 * DELIVERY_ATTEMPTED -> ASSIGNED was added for Delivery Attempt & Retry
 * Management: Business Owner/Manager "schedule retry" and "reassign
 * delivery executive" both go through changeOrderStatus's existing ASSIGNED
 * branch (it already requires + validates a deliveryStaffId), reusing the
 * same assignment machinery rather than a parallel one. OUT_FOR_DELIVERY is
 * kept as a legal direct transition too (manual/generic override) — not
 * removed, to avoid breaking the already-verified "same executive goes
 * straight back out" path.
 */
export const ORDER_STATUS_TRANSITIONS = Object.freeze({
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.ASSIGNED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.ASSIGNED]: [ORDER_STATUS.OUT_FOR_DELIVERY, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.OUT_FOR_DELIVERY]: [
    ORDER_STATUS.ARRIVED,
    ORDER_STATUS.DELIVERY_ATTEMPTED,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.ARRIVED]: [
    ORDER_STATUS.OTP_VERIFIED,
    ORDER_STATUS.DELIVERY_ATTEMPTED,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.OTP_VERIFIED]: [ORDER_STATUS.DELIVERED],
  [ORDER_STATUS.DELIVERY_ATTEMPTED]: [
    ORDER_STATUS.ASSIGNED,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.CANCELLED]: [],
});
