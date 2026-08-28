// Client-safe mirror of server/constants/customerStatus.js — see
// lib/orderStatus.js for why this stays separate from the server constant.
export const CUSTOMER_STATUS_LABELS = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export const CUSTOMER_STATUS_BADGE_VARIANTS = {
  ACTIVE: "success",
  INACTIVE: "neutral",
};
