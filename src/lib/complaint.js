// Client-safe mirror of server/constants/complaint.js — see
// lib/orderStatus.js/customerStatus.js for why these stay separate from the
// server constants (server/ is never imported into client components).

export const COMPLAINT_STATUS_LABELS = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const COMPLAINT_STATUS_BADGE_VARIANTS = {
  OPEN: "danger",
  IN_PROGRESS: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export const COMPLAINT_CATEGORY_LABELS = {
  DAMAGED_PRODUCT: "Damaged Product",
  LATE_DELIVERY: "Late Delivery",
  WRONG_ITEM: "Wrong Item",
  MISSING_ITEM: "Missing Item",
  POOR_SERVICE: "Poor Service",
  BILLING_ISSUE: "Billing Issue",
  OTHER: "Other",
};

export const COMPLAINT_PRIORITY_LABELS = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const COMPLAINT_PRIORITY_BADGE_VARIANTS = {
  LOW: "neutral",
  MEDIUM: "info",
  HIGH: "warning",
  URGENT: "danger",
};

export const COMPLAINT_SENTIMENT_LABELS = {
  POSITIVE: "Positive",
  NEUTRAL: "Neutral",
  NEGATIVE: "Negative",
};

export const COMPLAINT_SENTIMENT_BADGE_VARIANTS = {
  POSITIVE: "success",
  NEUTRAL: "neutral",
  NEGATIVE: "danger",
};

// AI analysis pipeline status — distinct from complaint resolution status
// above (COMPLAINT_STATUS_*).
export const AI_ANALYSIS_STATUS_LABELS = {
  PENDING: "Analyzing…",
  COMPLETED: "Analyzed",
  FAILED: "Analysis failed",
  UNAVAILABLE: "AI unavailable",
};
