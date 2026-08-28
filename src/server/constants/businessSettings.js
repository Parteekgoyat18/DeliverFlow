// Capability flags a Business Owner can grant/revoke for Business Managers
// (see AGENTS.md task "Staff permissions" — "Do not allow a Business
// Manager to modify Owner-level settings"). Default TRUE for every key so
// installing this feature doesn't silently lock out Managers from actions
// they could already perform everywhere in the app before this existed —
// an Owner has to deliberately turn a capability off.
export const STAFF_PERMISSION = Object.freeze({
  MANAGE_ORDERS: "manageOrders",
  MANAGE_CUSTOMERS: "manageCustomers",
  MANAGE_DELIVERY_STAFF: "manageDeliveryStaff",
  ASSIGN_DELIVERIES: "assignDeliveries",
  MANAGE_COMPLAINTS: "manageComplaints",
  MANAGE_PAYMENTS: "managePayments",
  VIEW_ANALYTICS: "viewAnalytics",
  VIEW_AUDIT_LOG: "viewAuditLog",
});
export const STAFF_PERMISSION_VALUES = Object.values(STAFF_PERMISSION);

export const DEFAULT_STAFF_PERMISSIONS = Object.freeze(
  Object.fromEntries(STAFF_PERMISSION_VALUES.map((key) => [key, true]))
);

// Which customer-facing notification events a business can individually
// mute. Keyed to match notification.service.js's ORDER_STATUS_NOTIFICATION/
// notifyPaymentReceived/notifyPaymentFailed event set — deliberately
// excludes DELIVERY_OTP_ISSUED, which is not a "preference," it's the
// mechanism the customer needs to complete the delivery.
export const NOTIFICATION_PREFERENCE = Object.freeze({
  ORDER_CREATED: "orderCreated",
  ORDER_ASSIGNED: "orderAssigned",
  DELIVERY_STARTED: "deliveryStarted",
  DELIVERY_ARRIVED: "deliveryArrived",
  DELIVERY_COMPLETED: "deliveryCompleted",
  DELIVERY_ATTEMPT_FAILED: "deliveryAttemptFailed",
  PAYMENT_RECEIVED: "paymentReceived",
  PAYMENT_FAILED: "paymentFailed",
});
export const NOTIFICATION_PREFERENCE_VALUES = Object.values(NOTIFICATION_PREFERENCE);

export const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze(
  Object.fromEntries(NOTIFICATION_PREFERENCE_VALUES.map((key) => [key, true]))
);

// Defaults chosen to exactly match this app's pre-existing hardcoded
// behavior, so installing Business Settings changes nothing for a business
// that never opens the settings page (existing delivery-execution/order
// smoke tests keep passing under these defaults).
export const DEFAULT_DELIVERY_SETTINGS = Object.freeze({
  deliveryFee: 0,
  maxDeliveryDistanceKm: null,
  codEnabled: true,
  onlinePaymentEnabled: true,
  otpRequired: true,
  photoRequired: true,
  signatureRequired: true,
});

export const DEFAULT_ORDER_SETTINGS = Object.freeze({
  orderNumberPrefix: "ORD",
  orderNumberPadding: 5,
  minOrderAmount: 0,
  cancellationWindowMinutes: null,
  disallowCancellationAfterDispatch: false,
  maxRetryAttempts: null,
});
