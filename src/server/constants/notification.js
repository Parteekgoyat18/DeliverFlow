// One value per notifiable event this app raises (the task's explicit list
// of 9 "important delivery events") plus GENERAL as a catch-all for
// anything else written directly via notification.service.js's
// createNotification. Keeping one enum value per event (rather than a
// generic ORDER_STATUS_CHANGED) is what lets the notification center render
// a distinct icon/label per event type.
export const NOTIFICATION_TYPE = Object.freeze({
  ORDER_CREATED: "ORDER_CREATED",
  ORDER_ASSIGNED: "ORDER_ASSIGNED",
  DELIVERY_STARTED: "DELIVERY_STARTED",
  DELIVERY_ARRIVED: "DELIVERY_ARRIVED",
  DELIVERY_OTP_ISSUED: "DELIVERY_OTP_ISSUED",
  DELIVERY_COMPLETED: "DELIVERY_COMPLETED",
  DELIVERY_ATTEMPT_FAILED: "DELIVERY_ATTEMPT_FAILED",
  PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  GENERAL: "GENERAL",
});
export const NOTIFICATION_TYPE_VALUES = Object.values(NOTIFICATION_TYPE);

export const NOTIFICATION_CHANNEL = Object.freeze({
  IN_APP: "IN_APP",
  EMAIL: "EMAIL",
  SMS: "SMS",
  PUSH: "PUSH",
});
export const NOTIFICATION_CHANNEL_VALUES = Object.values(NOTIFICATION_CHANNEL);

export const NOTIFICATION_STATUS = Object.freeze({
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
});
export const NOTIFICATION_STATUS_VALUES = Object.values(NOTIFICATION_STATUS);
