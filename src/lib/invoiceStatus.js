// Client-safe mirror of server/constants/invoiceStatus.js — see
// lib/orderStatus.js for why this stays separate from the server constant.
export const INVOICE_STATUS_LABELS = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  PAID: "Paid",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export const INVOICE_STATUS_VALUES = Object.keys(INVOICE_STATUS_LABELS);

export const INVOICE_STATUS_BADGE_VARIANTS = {
  DRAFT: "neutral",
  ISSUED: "info",
  PAID: "success",
  CANCELLED: "danger",
  REFUNDED: "warning",
};
