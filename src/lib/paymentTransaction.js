// Client-safe mirror of server/constants/paymentTransaction.js's type enum —
// labels only, for rendering Payment.transactions audit entries.
export const PAYMENT_TRANSACTION_TYPE_LABELS = {
  INITIATED: "Initiated",
  VERIFIED: "Verified",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  WEBHOOK_RECEIVED: "Webhook",
  COD_COLLECTED: "Cash collected",
};

export const PAYMENT_TRANSACTION_TYPE_BADGE_VARIANTS = {
  INITIATED: "neutral",
  VERIFIED: "success",
  FAILED: "danger",
  CANCELLED: "warning",
  WEBHOOK_RECEIVED: "info",
  COD_COLLECTED: "success",
};
