// Client-safe mirror of server/constants/availability.js — see
// lib/orderStatus.js for why this stays separate from the server constant.
export const AVAILABILITY_LABELS = {
  ONLINE: "Online",
  OFFLINE: "Offline",
  BUSY: "Busy",
};

export const AVAILABILITY_BADGE_VARIANTS = {
  ONLINE: "success",
  OFFLINE: "neutral",
  BUSY: "warning",
};
