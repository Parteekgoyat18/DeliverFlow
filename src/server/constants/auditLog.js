// Vocabulary for the platform-wide audit trail (AuditLog.model.js). Every
// action below has a real, wired-up caller somewhere in the app — this is
// deliberately not a superset of every conceivable event (e.g. no
// USER_ROLE_CHANGED: nothing in this codebase changes a user's role after
// creation, so there is nothing to log yet; add it here alongside a real
// caller if that feature is ever built, rather than logging a vocabulary
// entry no code path ever produces).
export const AUDIT_ACTION = Object.freeze({
  USER_LOGIN: "USER_LOGIN",
  USER_LOGIN_FAILED: "USER_LOGIN_FAILED",
  USER_LOGOUT: "USER_LOGOUT",
  BUSINESS_CREATED: "BUSINESS_CREATED",
  // BUSINESS_SUSPENDED/BUSINESS_ACTIVATED and USER_ENABLED/USER_DISABLED
  // below are also exactly "Super Admin action" — the concrete write paths
  // platformAdmin.service.js exposes, rather than a separate generic bucket.
  BUSINESS_SUSPENDED: "BUSINESS_SUSPENDED",
  BUSINESS_ACTIVATED: "BUSINESS_ACTIVATED",
  USER_CREATED: "USER_CREATED",
  USER_ENABLED: "USER_ENABLED",
  USER_DISABLED: "USER_DISABLED",
  CUSTOMER_CREATED: "CUSTOMER_CREATED",
  CUSTOMER_UPDATED: "CUSTOMER_UPDATED",
  DELIVERY_STAFF_CREATED: "DELIVERY_STAFF_CREATED",
  DELIVERY_ASSIGNED: "DELIVERY_ASSIGNED",
  DELIVERY_REASSIGNED: "DELIVERY_REASSIGNED",
  ORDER_CREATED: "ORDER_CREATED",
  ORDER_CANCELLED: "ORDER_CANCELLED",
  ORDER_STATUS_CHANGED: "ORDER_STATUS_CHANGED",
  PAYMENT_STATUS_CHANGED: "PAYMENT_STATUS_CHANGED",
  COD_COLLECTED: "COD_COLLECTED",
  DELIVERY_ATTEMPT_CREATED: "DELIVERY_ATTEMPT_CREATED",
  PROOF_OF_DELIVERY_SUBMITTED: "PROOF_OF_DELIVERY_SUBMITTED",
  INVOICE_GENERATED: "INVOICE_GENERATED",
  BUSINESS_SETTINGS_CHANGED: "BUSINESS_SETTINGS_CHANGED",
});
export const AUDIT_ACTION_VALUES = Object.values(AUDIT_ACTION);

export const AUDIT_ENTITY_TYPE = Object.freeze({
  USER: "USER",
  BUSINESS: "BUSINESS",
  CUSTOMER: "CUSTOMER",
  DELIVERY_STAFF: "DELIVERY_STAFF",
  ORDER: "ORDER",
  DELIVERY: "DELIVERY",
  PAYMENT: "PAYMENT",
  INVOICE: "INVOICE",
  DELIVERY_ATTEMPT: "DELIVERY_ATTEMPT",
  PROOF_OF_DELIVERY: "PROOF_OF_DELIVERY",
  BUSINESS_SETTINGS: "BUSINESS_SETTINGS",
});
export const AUDIT_ENTITY_TYPE_VALUES = Object.values(AUDIT_ENTITY_TYPE);

// actorRole is normally one of ROLE_VALUES (server/constants/roles.js),
// snapshotted from the authenticated user. Two sentinels cover the actors
// that aren't an authenticated tenant/platform user: SYSTEM (a webhook or
// other server-triggered write with no human actor, e.g. the Razorpay
// webhook, automatic invoice generation) and ANONYMOUS (a failed login
// attempt — by definition never successfully authenticated).
export const AUDIT_SYSTEM_ACTOR_ROLE = "SYSTEM";
export const AUDIT_ANONYMOUS_ACTOR_ROLE = "ANONYMOUS";
export const AUDIT_ACTOR_ROLE_VALUES = [
  AUDIT_SYSTEM_ACTOR_ROLE,
  AUDIT_ANONYMOUS_ACTOR_ROLE,
];
