// Client-safe mirror of server/constants/auditLog.js's key names and labels
// — src/server/ is never imported into client components (PROGRESS.md
// architecture #3), so this list is kept in sync by hand, same pattern as
// lib/orderStatus.js / lib/superAdmin.js.

export const AUDIT_ACTION_VALUES = [
  "USER_LOGIN",
  "USER_LOGIN_FAILED",
  "USER_LOGOUT",
  "BUSINESS_CREATED",
  "BUSINESS_SUSPENDED",
  "BUSINESS_ACTIVATED",
  "USER_CREATED",
  "USER_ENABLED",
  "USER_DISABLED",
  "CUSTOMER_CREATED",
  "CUSTOMER_UPDATED",
  "DELIVERY_STAFF_CREATED",
  "DELIVERY_ASSIGNED",
  "DELIVERY_REASSIGNED",
  "ORDER_CREATED",
  "ORDER_CANCELLED",
  "ORDER_STATUS_CHANGED",
  "PAYMENT_STATUS_CHANGED",
  "COD_COLLECTED",
  "DELIVERY_ATTEMPT_CREATED",
  "PROOF_OF_DELIVERY_SUBMITTED",
  "INVOICE_GENERATED",
  "BUSINESS_SETTINGS_CHANGED",
];

export const AUDIT_ACTION_LABELS = {
  USER_LOGIN: "User login",
  USER_LOGIN_FAILED: "Failed login",
  USER_LOGOUT: "User logout",
  BUSINESS_CREATED: "Business created",
  BUSINESS_SUSPENDED: "Business suspended",
  BUSINESS_ACTIVATED: "Business activated",
  USER_CREATED: "User created",
  USER_ENABLED: "Account enabled",
  USER_DISABLED: "Account disabled",
  CUSTOMER_CREATED: "Customer created",
  CUSTOMER_UPDATED: "Customer updated",
  DELIVERY_STAFF_CREATED: "Delivery staff created",
  DELIVERY_ASSIGNED: "Delivery assigned",
  DELIVERY_REASSIGNED: "Delivery reassigned",
  ORDER_CREATED: "Order created",
  ORDER_CANCELLED: "Order cancelled",
  ORDER_STATUS_CHANGED: "Order status changed",
  PAYMENT_STATUS_CHANGED: "Payment status changed",
  COD_COLLECTED: "COD collected",
  DELIVERY_ATTEMPT_CREATED: "Delivery attempt created",
  PROOF_OF_DELIVERY_SUBMITTED: "Proof of delivery submitted",
  INVOICE_GENERATED: "Invoice generated",
  BUSINESS_SETTINGS_CHANGED: "Business settings changed",
};

const DANGER_ACTIONS = new Set([
  "USER_LOGIN_FAILED",
  "BUSINESS_SUSPENDED",
  "USER_DISABLED",
  "ORDER_CANCELLED",
]);
const SUCCESS_ACTIONS = new Set([
  "USER_LOGIN",
  "BUSINESS_CREATED",
  "BUSINESS_ACTIVATED",
  "USER_CREATED",
  "USER_ENABLED",
  "CUSTOMER_CREATED",
  "DELIVERY_STAFF_CREATED",
  "DELIVERY_ASSIGNED",
  "ORDER_CREATED",
  "COD_COLLECTED",
  "PROOF_OF_DELIVERY_SUBMITTED",
  "INVOICE_GENERATED",
]);
const WARNING_ACTIONS = new Set(["DELIVERY_ATTEMPT_CREATED"]);

export function getAuditActionBadgeVariant(action) {
  if (DANGER_ACTIONS.has(action)) return "danger";
  if (WARNING_ACTIONS.has(action)) return "warning";
  if (SUCCESS_ACTIONS.has(action)) return "success";
  return "info";
}

export const AUDIT_ENTITY_TYPE_VALUES = [
  "USER",
  "BUSINESS",
  "CUSTOMER",
  "DELIVERY_STAFF",
  "ORDER",
  "DELIVERY",
  "PAYMENT",
  "INVOICE",
  "DELIVERY_ATTEMPT",
  "PROOF_OF_DELIVERY",
  "BUSINESS_SETTINGS",
];

export const AUDIT_ENTITY_TYPE_LABELS = {
  USER: "User",
  BUSINESS: "Business",
  CUSTOMER: "Customer",
  DELIVERY_STAFF: "Delivery staff",
  ORDER: "Order",
  DELIVERY: "Delivery",
  PAYMENT: "Payment",
  INVOICE: "Invoice",
  DELIVERY_ATTEMPT: "Delivery attempt",
  PROOF_OF_DELIVERY: "Proof of delivery",
  BUSINESS_SETTINGS: "Business settings",
};
