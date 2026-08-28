// Client-safe mirror of server/constants/superAdmin.js — see
// lib/orderStatus.js for why this stays separate from the server constant.
export const BUSINESS_ACCOUNT_STATUS_LABELS = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

export const BUSINESS_ACCOUNT_STATUS_BADGE_VARIANTS = {
  ACTIVE: "success",
  SUSPENDED: "danger",
};

export const PLATFORM_USER_STATUS_LABELS = {
  ACTIVE: "Active",
  DISABLED: "Disabled",
};

export const PLATFORM_USER_STATUS_BADGE_VARIANTS = {
  ACTIVE: "success",
  DISABLED: "danger",
};

export const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  BUSINESS_OWNER: "Business Owner",
  BUSINESS_MANAGER: "Business Manager",
  DELIVERY_EXECUTIVE: "Delivery Executive",
  CUSTOMER: "Customer",
};

// Audit action labels now live in lib/auditLog.js, alongside every other
// audited action's client-safe label (this file superseded
// SUPER_ADMIN_AUDIT_ACTION_LABELS, which only covered 4 of them).
