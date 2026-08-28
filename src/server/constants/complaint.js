export const COMPLAINT_CATEGORY = Object.freeze({
  DAMAGED_PRODUCT: "DAMAGED_PRODUCT",
  LATE_DELIVERY: "LATE_DELIVERY",
  WRONG_ITEM: "WRONG_ITEM",
  MISSING_ITEM: "MISSING_ITEM",
  POOR_SERVICE: "POOR_SERVICE",
  BILLING_ISSUE: "BILLING_ISSUE",
  OTHER: "OTHER",
});
export const COMPLAINT_CATEGORY_VALUES = Object.values(COMPLAINT_CATEGORY);

export const COMPLAINT_PRIORITY = Object.freeze({
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  URGENT: "URGENT",
});
export const COMPLAINT_PRIORITY_VALUES = Object.values(COMPLAINT_PRIORITY);

export const COMPLAINT_SENTIMENT = Object.freeze({
  POSITIVE: "POSITIVE",
  NEUTRAL: "NEUTRAL",
  NEGATIVE: "NEGATIVE",
});
export const COMPLAINT_SENTIMENT_VALUES = Object.values(COMPLAINT_SENTIMENT);

// Human resolution workflow — independent of the AI analysis status below.
export const COMPLAINT_STATUS = Object.freeze({
  OPEN: "OPEN",
  IN_PROGRESS: "IN_PROGRESS",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
});
export const COMPLAINT_STATUS_VALUES = Object.values(COMPLAINT_STATUS);

// Whether the AI classification succeeded — deliberately separate from
// COMPLAINT_STATUS so "AI is down" never blocks logging or resolving a
// complaint. UNAVAILABLE = no API key configured; FAILED = call attempted
// and errored (timeout, refusal, malformed response, etc).
export const AI_ANALYSIS_STATUS = Object.freeze({
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  UNAVAILABLE: "UNAVAILABLE",
});
export const AI_ANALYSIS_STATUS_VALUES = Object.values(AI_ANALYSIS_STATUS);
