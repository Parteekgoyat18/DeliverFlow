import { ORDER_STATUS_LABELS } from "@/lib/orderStatus";

// A calmer, 3-tone reading of order status just for the redesigned
// dashboard's cards (Delivered = muted green, Pending = muted amber,
// everything "in motion" = muted olive) — deliberately not the same
// mapping as lib/orderStatus.js's ORDER_STATUS_BADGE_VARIANTS (which uses
// "info"/"neutral" for these and is still used by Orders/Live Tracking
// pages), since the brief asks for this specific earthy 3-color scheme.
const DASHBOARD_STATUS_VARIANTS = {
  PENDING: "warning",
  ASSIGNED: "olive",
  OUT_FOR_DELIVERY: "olive",
  ARRIVED: "olive",
  OTP_VERIFIED: "olive",
  DELIVERED: "success",
  DELIVERY_ATTEMPTED: "warning",
  CANCELLED: "danger",
};

export function dashboardStatusVariant(status) {
  return DASHBOARD_STATUS_VARIANTS[status] ?? "neutral";
}

export function dashboardStatusLabel(status) {
  return ORDER_STATUS_LABELS[status] ?? status;
}
