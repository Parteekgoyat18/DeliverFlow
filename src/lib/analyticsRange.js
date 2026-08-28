// Client-safe mirror of server/constants/analyticsRange.js — see
// lib/orderStatus.js for why these stay separate from the server constants.
export const ANALYTICS_RANGE_LABELS = {
  TODAY: "Today",
  YESTERDAY: "Yesterday",
  LAST_7_DAYS: "Last 7 days",
  LAST_30_DAYS: "Last 30 days",
  CUSTOM: "Custom range",
};

export const ANALYTICS_RANGE_VALUES = Object.keys(ANALYTICS_RANGE_LABELS);
