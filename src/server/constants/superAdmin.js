// Business.isActive already exists (Phase 0) — these are just the
// Super Admin-facing vocabulary for it, mirroring customerStatus.js's
// ACTIVE/INACTIVE pattern with wording that matches this feature's own
// spec ("Activate business" / "Suspend business").
export const BUSINESS_ACCOUNT_STATUS = Object.freeze({
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
});
export const BUSINESS_ACCOUNT_STATUS_VALUES = Object.values(BUSINESS_ACCOUNT_STATUS);

// Same idea for User.isActive, from the Super Admin's platform-wide view —
// "Disable abusive accounts" per this feature's spec.
export const PLATFORM_USER_STATUS = Object.freeze({
  ACTIVE: "ACTIVE",
  DISABLED: "DISABLED",
});
export const PLATFORM_USER_STATUS_VALUES = Object.values(PLATFORM_USER_STATUS);

// Super Admin audit actions/target types used to live here as their own
// narrow vocabulary (SUPER_ADMIN_AUDIT_ACTION/TARGET_TYPE) — superseded by
// the platform-wide AUDIT_ACTION/AUDIT_ENTITY_TYPE enums in
// server/constants/auditLog.js, which every audited action in the app now
// shares (BUSINESS_ACTIVATED/BUSINESS_SUSPENDED/USER_ENABLED/USER_DISABLED
// still exist there, unchanged in meaning).
