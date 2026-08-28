// Client-safe mirror of server/constants/notification.js's NOTIFICATION_TYPE
// enum — labels/badge variants only, for rendering the notification center.
export const NOTIFICATION_TYPE_LABELS = {
  ORDER_CREATED: "Order created",
  ORDER_ASSIGNED: "Order assigned",
  DELIVERY_STARTED: "Delivery started",
  DELIVERY_ARRIVED: "Executive arrived",
  DELIVERY_OTP_ISSUED: "OTP generated",
  DELIVERY_COMPLETED: "Delivery completed",
  DELIVERY_ATTEMPT_FAILED: "Delivery failed",
  PAYMENT_RECEIVED: "Payment received",
  PAYMENT_FAILED: "Payment failed",
  GENERAL: "Notification",
};

export const NOTIFICATION_TYPE_BADGE_VARIANTS = {
  ORDER_CREATED: "info",
  ORDER_ASSIGNED: "info",
  DELIVERY_STARTED: "info",
  DELIVERY_ARRIVED: "info",
  DELIVERY_OTP_ISSUED: "neutral",
  DELIVERY_COMPLETED: "success",
  DELIVERY_ATTEMPT_FAILED: "danger",
  PAYMENT_RECEIVED: "success",
  PAYMENT_FAILED: "danger",
  GENERAL: "neutral",
};
