// Client-safe mirror of server/constants/deliveryStaffStatus.js — see
// lib/orderStatus.js for why this stays separate from the server constant.
export const DELIVERY_STAFF_STATUS_LABELS = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
};

export const DELIVERY_STAFF_STATUS_BADGE_VARIANTS = {
  ACTIVE: "success",
  INACTIVE: "neutral",
  SUSPENDED: "danger",
};
