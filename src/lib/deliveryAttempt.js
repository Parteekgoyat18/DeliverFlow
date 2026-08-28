// Client-safe mirror of server/constants/deliveryAttempt.js — kept separate
// so UI bundles never pull in server-only code for a handful of label
// lookups (same rationale as lib/orderStatus.js).
export const DELIVERY_ATTEMPT_REASON_LABELS = {
  CUSTOMER_UNAVAILABLE: "Customer unavailable",
  WRONG_ADDRESS: "Wrong address",
  CUSTOMER_REJECTED: "Customer rejected",
  PAYMENT_ISSUE: "Payment issue",
  DAMAGED_PACKAGE: "Damaged package",
  CUSTOMER_REQUESTED_RESCHEDULE: "Reschedule requested",
  OTHER: "Other",
};

export const DELIVERY_ATTEMPT_REASON_VALUES = Object.keys(DELIVERY_ATTEMPT_REASON_LABELS);

// Mirrors server/constants/deliveryAttempt.js's
// DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES — UX sugar only (marks the notes
// field required in the form); the backend re-validates independently.
export const DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES = ["OTHER"];
