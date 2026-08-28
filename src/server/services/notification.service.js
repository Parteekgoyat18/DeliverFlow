import mongoose from "mongoose";
import { Notification, User, Customer, DeliveryStaff } from "@/server/models";
import { connectToDatabase } from "@/server/config/db";
import { env } from "@/server/config/env";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError } from "@/server/errors/AppError";
import { ROLES } from "@/server/constants/roles";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import {
  NOTIFICATION_TYPE,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_STATUS,
} from "@/server/constants/notification";
import { OTP_TTL_MINUTES } from "@/server/constants/otp";
import { NOTIFICATION_PREFERENCE } from "@/server/constants/businessSettings";
import { getBusinessConfig } from "@/server/services/business.service";
import { buildPagination, buildDateRangeFilter } from "@/server/utils/queryHelpers";

// Maps each customer-facing NOTIFICATION_TYPE to its Business Settings —
// Delivery Settings — "customer notification preferences" toggle. Types with
// no entry here (DELIVERY_OTP_ISSUED, GENERAL) are never gated — OTP
// delivery isn't a "preference," it's how the customer completes the
// delivery (sendOtpNotification, above, doesn't consult this at all).
const CUSTOMER_NOTIFICATION_PREFERENCE_KEY = {
  [NOTIFICATION_TYPE.ORDER_CREATED]: NOTIFICATION_PREFERENCE.ORDER_CREATED,
  [NOTIFICATION_TYPE.ORDER_ASSIGNED]: NOTIFICATION_PREFERENCE.ORDER_ASSIGNED,
  [NOTIFICATION_TYPE.DELIVERY_STARTED]: NOTIFICATION_PREFERENCE.DELIVERY_STARTED,
  [NOTIFICATION_TYPE.DELIVERY_ARRIVED]: NOTIFICATION_PREFERENCE.DELIVERY_ARRIVED,
  [NOTIFICATION_TYPE.DELIVERY_COMPLETED]: NOTIFICATION_PREFERENCE.DELIVERY_COMPLETED,
  [NOTIFICATION_TYPE.DELIVERY_ATTEMPT_FAILED]:
    NOTIFICATION_PREFERENCE.DELIVERY_ATTEMPT_FAILED,
  [NOTIFICATION_TYPE.PAYMENT_RECEIVED]: NOTIFICATION_PREFERENCE.PAYMENT_RECEIVED,
  [NOTIFICATION_TYPE.PAYMENT_FAILED]: NOTIFICATION_PREFERENCE.PAYMENT_FAILED,
};

/**
 * Whether this business wants its customer notified of a given event type —
 * only ever gates the *customer* recipient (managers still always see every
 * event that already notified them before this feature existed). Types with
 * no mapping default enabled (the same "nothing to opt out of" posture as a
 * business that never opens the settings page).
 */
async function isCustomerNotificationEnabled(tenantId, type) {
  const preferenceKey = CUSTOMER_NOTIFICATION_PREFERENCE_KEY[type];
  if (!preferenceKey) return true;
  const { deliverySettings } = await getBusinessConfig(tenantId);
  return deliverySettings.customerNotificationPreferences?.[preferenceKey] ?? true;
}

/**
 * Dev-only stand-ins for a real SMS/Email provider (Twilio/SendGrid/etc.) —
 * no credentials are configured for this project yet (.env.example). These
 * are the two functions to replace once real credentials exist; nothing
 * else in this file needs to change.
 *
 * Production never prints the raw code: with no real provider wired up,
 * console output is the one place a plaintext OTP could otherwise leak into
 * a log aggregator/anyone with log access, defeating the point of "the
 * executive must be with the customer to read the code" (deliveryExecution
 * .service.js). Dev/test keep the full message unchanged — the integration/
 * E2E suite reads this exact "[DEV SMS] ... OTP is <code>" line back out of
 * server stdout (tests/setup/otpLogReader.js) to simulate receiving the SMS.
 */
function dispatchOtpSms(phone, code) {
  if (env.NODE_ENV === "production") {
    console.warn(
      `[notification.service] No SMS provider configured — OTP for ${phone} was not delivered. Configure a real provider before relying on this in production (see .env.example).`
    );
    return;
  }
  console.log(
    `[DEV SMS] to ${phone}: Your DeliverFlow delivery OTP is ${code}. Valid ${OTP_TTL_MINUTES} min. Do not share this code.`
  );
}

function dispatchOtpEmail(email, code) {
  if (env.NODE_ENV === "production") {
    console.warn(
      `[notification.service] No Email provider configured — OTP for ${email} was not delivered. Configure a real provider before relying on this in production (see .env.example).`
    );
    return;
  }
  console.log(
    `[DEV EMAIL] to ${email}: Your DeliverFlow delivery OTP is ${code}. Valid ${OTP_TTL_MINUTES} min.`
  );
}

/**
 * Delivers a freshly-issued OTP to the customer. Writes a persisted IN_APP
 * Notification when the customer has portal access (linkedUserId) — its
 * message deliberately never contains the raw digits, so this doesn't just
 * relocate the "OTP stored as plaintext" problem from ProofOfDelivery into
 * Notification. The actual code reaches the customer only through the
 * dispatch functions above (console-logged in dev).
 *
 * Never throws — a notification failure must not block OTP issuance, since
 * the hashed code is already committed to ProofOfDelivery by the time this
 * runs; the executive can still ask the customer to check, or resend.
 */
export async function sendOtpNotification({ tenantId, order, customer, code }) {
  await connectToDatabase();
  let notification = null;
  try {
    if (customer.linkedUserId) {
      notification = await Notification.create({
        businessId: tenantId,
        recipientUserId: customer.linkedUserId,
        type: NOTIFICATION_TYPE.DELIVERY_OTP_ISSUED,
        channel: NOTIFICATION_CHANNEL.IN_APP,
        title: "Delivery OTP sent",
        message: `Your delivery OTP for order ${order.orderNumber} has been sent — check your phone/email.`,
        relatedOrderId: order._id,
        status: NOTIFICATION_STATUS.PENDING,
      });
    }

    dispatchOtpSms(customer.phone, code);
    if (customer.email) dispatchOtpEmail(customer.email, code);

    if (notification) {
      notification.status = NOTIFICATION_STATUS.SENT;
      notification.sentAt = new Date();
      await notification.save();
    }
  } catch (error) {
    if (notification) {
      notification.status = NOTIFICATION_STATUS.FAILED;
      await notification.save().catch(() => {});
    }
    console.error("[notification.service] OTP dispatch failed", error);
  }
}

// ---------------------------------------------------------------------------
// Generic notification architecture (Phase 4). sendOtpNotification above
// predates this and is left exactly as-is (already live-verified, and its
// SMS/email dispatch of the raw code doesn't fit the generic shape below) —
// everything from here down is the single, reusable write path every other
// notifiable event in the app goes through, plus the in-app notification
// center's own read/write endpoints (list, unread count, mark read).
// ---------------------------------------------------------------------------

/**
 * Every Business Owner/Manager for a tenant, minus whoever just performed
 * the action being notified about (no self-notifying an action you took
 * yourself). Inactive users are excluded — matches this codebase's existing
 * "suspended/deactivated staff lose access immediately" posture elsewhere.
 */
async function getBusinessManagementUserIds(tenantId, excludeUserId) {
  const users = await User.find({
    businessId: tenantId,
    role: { $in: [ROLES.BUSINESS_OWNER, ROLES.BUSINESS_MANAGER] },
    isActive: true,
  }).select("_id");
  const excludeId = excludeUserId ? String(excludeUserId) : null;
  return users.map((u) => u._id).filter((id) => String(id) !== excludeId);
}

/**
 * The single write path for every in-app notification below — one row per
 * recipient (mirrors sendOtpNotification's own one-row-per-customer shape),
 * so "recipient" stays a plain required field on the model rather than an
 * array. Never throws: a notification failing to persist must never roll
 * back or block whatever business action triggered it.
 */
async function createNotification({
  tenantId,
  recipientUserId,
  type,
  title,
  message,
  relatedOrderId,
  channel = NOTIFICATION_CHANNEL.IN_APP,
}) {
  try {
    const notification = await Notification.create({
      businessId: tenantId,
      recipientUserId,
      type,
      channel,
      title,
      message,
      relatedOrderId,
      status: NOTIFICATION_STATUS.PENDING,
    });
    await dispatchNotification(notification);
    return notification;
  } catch (error) {
    console.error(`[notification.service] failed to create ${type} notification`, error);
    return null;
  }
}

/**
 * Channel dispatch — the extension point for real external channels later
 * (task requirement: "implement the architecture so external channels can
 * later be added"). IN_APP needs no outbound call at all: persisting the row
 * above IS the delivery, so it's marked SENT immediately. EMAIL/SMS/PUSH
 * have no provider configured yet (this task's explicit scope is in-app
 * only, and no real credentials exist in env.js) — those channels are left
 * PENDING rather than faked as SENT. Wiring a real provider later means
 * adding a branch here (e.g. call a Twilio/SendGrid/FCM client and flip the
 * status); createNotification and every notifyXxx function below stay
 * unchanged.
 */
async function dispatchNotification(notification) {
  if (notification.channel !== NOTIFICATION_CHANNEL.IN_APP) return;
  notification.status = NOTIFICATION_STATUS.SENT;
  notification.sentAt = new Date();
  await notification.save();
}

/** Fan-out helper — one createNotification call per unique recipient. */
async function notifyMany(tenantId, recipientUserIds, payload) {
  const uniqueIds = [...new Set(recipientUserIds.map((id) => String(id)))].filter(
    Boolean
  );
  await Promise.all(
    uniqueIds.map((recipientUserId) =>
      createNotification({ tenantId, recipientUserId, ...payload })
    )
  );
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * "Order created" — notifies every other Business Owner/Manager (visibility
 * for multi-user businesses) and the customer, if they have portal access.
 * Never throws; called after order.service.js's createOrder has already
 * committed, so a notification failure can never undo order creation.
 */
export async function notifyOrderCreated({ tenantId, order, customer, actorUserId }) {
  try {
    await connectToDatabase();
    const managerIds = await getBusinessManagementUserIds(tenantId, actorUserId);
    const recipientIds = [...managerIds];
    if (
      customer?.linkedUserId &&
      (await isCustomerNotificationEnabled(tenantId, NOTIFICATION_TYPE.ORDER_CREATED))
    ) {
      recipientIds.push(customer.linkedUserId);
    }

    await notifyMany(tenantId, recipientIds, {
      type: NOTIFICATION_TYPE.ORDER_CREATED,
      title: "New order created",
      message: `Order ${order.orderNumber} was created for ${customer?.name ?? "a customer"}.`,
      relatedOrderId: order._id,
    });
  } catch (error) {
    console.error("[notification.service] notifyOrderCreated failed", error);
  }
}

// Which Order.status transitions are notification-worthy, and how to
// describe each one — deliberately keyed by ORDER_STATUS so this stays in
// sync with orderStateMachine.service.js's changeOrderStatus (the one
// function that writes Order.status, PROGRESS.md architecture #8) without
// that file needing to know anything about notifications itself beyond
// calling notifyOrderStatusChange once, after its transaction commits.
const ORDER_STATUS_NOTIFICATION = {
  [ORDER_STATUS.ASSIGNED]: {
    type: NOTIFICATION_TYPE.ORDER_ASSIGNED,
    title: "Delivery assigned",
    message: (order, staffName) =>
      `Order ${order.orderNumber} has been assigned${staffName ? ` to ${staffName}` : ""}.`,
  },
  [ORDER_STATUS.OUT_FOR_DELIVERY]: {
    type: NOTIFICATION_TYPE.DELIVERY_STARTED,
    title: "Delivery started",
    message: (order) => `Order ${order.orderNumber} is out for delivery.`,
  },
  [ORDER_STATUS.ARRIVED]: {
    type: NOTIFICATION_TYPE.DELIVERY_ARRIVED,
    title: "Delivery executive arrived",
    message: (order) =>
      `The delivery executive has arrived for order ${order.orderNumber}.`,
  },
  [ORDER_STATUS.DELIVERED]: {
    type: NOTIFICATION_TYPE.DELIVERY_COMPLETED,
    title: "Delivery completed",
    message: (order) => `Order ${order.orderNumber} has been delivered.`,
  },
  [ORDER_STATUS.DELIVERY_ATTEMPTED]: {
    type: NOTIFICATION_TYPE.DELIVERY_ATTEMPT_FAILED,
    title: "Delivery attempt failed",
    message: (order) =>
      `A delivery attempt for order ${order.orderNumber} was unsuccessful.`,
  },
};

/**
 * Fired from orderStateMachine.service.js right after a status change
 * commits. Recipients are the linked customer (if any), every Business
 * Owner/Manager except whoever performed the change, and — for the ASSIGNED
 * transition specifically — the newly-assigned delivery executive. Statuses
 * with no entry in ORDER_STATUS_NOTIFICATION (PENDING, OTP_VERIFIED,
 * CANCELLED) are silently skipped — not every transition is one of this
 * task's 9 notifiable events. Never throws.
 */
export async function notifyOrderStatusChange({
  tenantId,
  order,
  toStatus,
  actorUserId,
}) {
  const config = ORDER_STATUS_NOTIFICATION[toStatus];
  if (!config) return;

  try {
    await connectToDatabase();
    const [customer, managerIds, staff] = await Promise.all([
      Customer.findOne({ businessId: tenantId, _id: order.customerId }),
      getBusinessManagementUserIds(tenantId, actorUserId),
      order.deliveryStaffId
        ? DeliveryStaff.findOne({
            businessId: tenantId,
            _id: order.deliveryStaffId,
          }).populate("userId")
        : null,
    ]);

    const recipientIds = [...managerIds];
    if (
      customer?.linkedUserId &&
      (await isCustomerNotificationEnabled(tenantId, config.type))
    ) {
      recipientIds.push(customer.linkedUserId);
    }
    if (
      toStatus === ORDER_STATUS.ASSIGNED &&
      staff?.userId &&
      String(staff.userId._id) !== String(actorUserId)
    ) {
      recipientIds.push(staff.userId._id);
    }

    await notifyMany(tenantId, recipientIds, {
      type: config.type,
      title: config.title,
      message: config.message(order, staff?.userId?.name),
      relatedOrderId: order._id,
    });
  } catch (error) {
    console.error("[notification.service] notifyOrderStatusChange failed", error);
  }
}

/**
 * "Payment successful" — covers all three settlement paths in
 * payment.service.js (COD collection, client-side online verify, and the
 * Razorpay webhook's payment.captured event). Notifies the linked customer
 * and every Business Owner/Manager except the actor (webhook calls pass no
 * actorUserId, so every manager is notified there).
 */
export async function notifyPaymentReceived({ tenantId, order, amount, actorUserId }) {
  try {
    await connectToDatabase();
    const [customer, managerIds] = await Promise.all([
      Customer.findOne({ businessId: tenantId, _id: order.customerId }),
      getBusinessManagementUserIds(tenantId, actorUserId),
    ]);
    const recipientIds = [...managerIds];
    if (
      customer?.linkedUserId &&
      (await isCustomerNotificationEnabled(tenantId, NOTIFICATION_TYPE.PAYMENT_RECEIVED))
    ) {
      recipientIds.push(customer.linkedUserId);
    }

    await notifyMany(tenantId, recipientIds, {
      type: NOTIFICATION_TYPE.PAYMENT_RECEIVED,
      title: "Payment received",
      message: `Payment of ${inrFormatter.format(amount ?? 0)} received for order ${order.orderNumber}.`,
      relatedOrderId: order._id,
    });
  } catch (error) {
    console.error("[notification.service] notifyPaymentReceived failed", error);
  }
}

/**
 * "Payment failed" — deliberately only fired from the Razorpay webhook's
 * payment.failed event (payment.service.js), never from a client-reported
 * cancel/dismiss. Matches this codebase's existing "cancelled ≠ failed, only
 * the webhook is authoritative for a real failure" design decision
 * (PROGRESS.md, Payments section).
 */
export async function notifyPaymentFailed({ tenantId, order }) {
  try {
    await connectToDatabase();
    const [customer, managerIds] = await Promise.all([
      Customer.findOne({ businessId: tenantId, _id: order.customerId }),
      getBusinessManagementUserIds(tenantId),
    ]);
    const recipientIds = [...managerIds];
    if (
      customer?.linkedUserId &&
      (await isCustomerNotificationEnabled(tenantId, NOTIFICATION_TYPE.PAYMENT_FAILED))
    ) {
      recipientIds.push(customer.linkedUserId);
    }

    await notifyMany(tenantId, recipientIds, {
      type: NOTIFICATION_TYPE.PAYMENT_FAILED,
      title: "Payment failed",
      message: `A payment attempt for order ${order.orderNumber} failed.`,
      relatedOrderId: order._id,
    });
  } catch (error) {
    console.error("[notification.service] notifyPaymentFailed failed", error);
  }
}

// ---------------------------------------------------------------------------
// In-app notification center — the recipient-facing read/write side (list,
// unread count, mark read). Every function here is scoped to the caller's
// own notifications only (recipientUserId: user._id), on top of the usual
// tenant scoping — no role restriction, since every role (including
// Customer) can be a notification recipient.
// ---------------------------------------------------------------------------

function sanitizeNotification(notification) {
  return {
    id: String(notification._id),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    relatedOrderId: notification.relatedOrderId
      ? String(notification.relatedOrderId)
      : null,
    isRead: notification.isRead,
    readAt: notification.readAt ?? null,
    createdAt: notification.createdAt,
  };
}

export async function listMyNotifications(
  user,
  { page, limit, unreadOnly, type, dateFrom, dateTo, sortOrder }
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = { businessId: tenantId, recipientUserId: user._id };
  if (unreadOnly) filter.isRead = false;
  if (type && type !== "ALL") filter.type = type;
  const dateFilter = buildDateRangeFilter(dateFrom, dateTo);
  if (dateFilter) filter.createdAt = dateFilter;

  const skip = (page - 1) * limit;
  const sort = { createdAt: sortOrder === "asc" ? 1 : -1 };
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort(sort).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      businessId: tenantId,
      recipientUserId: user._id,
      isRead: false,
    }),
  ]);

  return {
    notifications: notifications.map(sanitizeNotification),
    unreadCount,
    pagination: buildPagination(page, limit, total),
  };
}

export async function getUnreadNotificationCount(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const count = await Notification.countDocuments({
    businessId: tenantId,
    recipientUserId: user._id,
    isRead: false,
  });
  return { count };
}

export async function markNotificationRead(user, notificationId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  if (!mongoose.isValidObjectId(notificationId)) {
    throw new NotFoundError("Notification not found");
  }
  const notification = await Notification.findOne({
    _id: notificationId,
    businessId: tenantId,
    recipientUserId: user._id,
  });
  if (!notification) {
    throw new NotFoundError("Notification not found");
  }
  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }
  return sanitizeNotification(notification);
}

export async function markAllNotificationsRead(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  await Notification.updateMany(
    { businessId: tenantId, recipientUserId: user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { success: true };
}
