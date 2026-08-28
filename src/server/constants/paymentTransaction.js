// Append-only audit trail entry types for Payment.transactions (Payment.model.js).
// Distinct from PAYMENT_STATUS (the settlement outcome) — this is the finer-
// grained "what happened and who reported it" log used for the online-gateway
// lifecycle (initiated/verified/failed/cancelled/webhook) and COD collection.
export const PAYMENT_TRANSACTION_TYPE = Object.freeze({
  INITIATED: "INITIATED",
  VERIFIED: "VERIFIED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  WEBHOOK_RECEIVED: "WEBHOOK_RECEIVED",
  COD_COLLECTED: "COD_COLLECTED",
});
export const PAYMENT_TRANSACTION_TYPE_VALUES = Object.values(PAYMENT_TRANSACTION_TYPE);

// Who/what reported this transaction entry — never trusted equally: only
// entries written by payment.service.js after a verified signature or a
// verified webhook signature can ever move Payment.status to PAID/FAILED.
export const PAYMENT_TRANSACTION_SOURCE = Object.freeze({
  CLIENT: "CLIENT",
  WEBHOOK: "WEBHOOK",
  SYSTEM: "SYSTEM",
});
export const PAYMENT_TRANSACTION_SOURCE_VALUES = Object.values(
  PAYMENT_TRANSACTION_SOURCE
);
