// Client-safe mirror of server/constants/orderStatus.js and
// server/constants/paymentStatus.js — kept separate so UI bundles never pull
// in server-only code for a handful of label/color lookups.
export const ORDER_STATUS_LABELS = {
  PENDING: "Pending",
  ASSIGNED: "Assigned",
  OUT_FOR_DELIVERY: "Out for delivery",
  ARRIVED: "Arrived",
  OTP_VERIFIED: "OTP verified",
  DELIVERED: "Delivered",
  DELIVERY_ATTEMPTED: "Attempted",
  CANCELLED: "Cancelled",
};

export const ORDER_STATUS_VALUES = Object.keys(ORDER_STATUS_LABELS);

export const ORDER_STATUS_BADGE_VARIANTS = {
  PENDING: "neutral",
  ASSIGNED: "info",
  OUT_FOR_DELIVERY: "info",
  ARRIVED: "info",
  OTP_VERIFIED: "info",
  DELIVERED: "success",
  DELIVERY_ATTEMPTED: "warning",
  CANCELLED: "danger",
};

/**
 * Mirrors server/constants/orderStatus.js's ORDER_STATUS_TRANSITIONS —
 * used only to decide which "change status" buttons to show. The backend
 * (orderStateMachine.service.js) re-validates independently on every
 * request; this map is UX sugar, never the source of truth.
 */
export const ORDER_STATUS_TRANSITIONS = {
  PENDING: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["ARRIVED", "DELIVERY_ATTEMPTED", "CANCELLED"],
  ARRIVED: ["OTP_VERIFIED", "DELIVERY_ATTEMPTED", "CANCELLED"],
  OTP_VERIFIED: ["DELIVERED"],
  DELIVERY_ATTEMPTED: ["ASSIGNED", "OUT_FOR_DELIVERY", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const PAYMENT_STATUS_LABELS = {
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

export const PAYMENT_STATUS_VALUES = Object.keys(PAYMENT_STATUS_LABELS);

export const PAYMENT_STATUS_BADGE_VARIANTS = {
  PENDING: "neutral",
  PAID: "success",
  FAILED: "danger",
  REFUNDED: "warning",
};
