import mongoose from "mongoose";
import { addressSchema } from "@/server/models/shared/address.schema";
import { BUSINESS_TYPES } from "@/lib/businessTypes";
import {
  DEFAULT_DELIVERY_SETTINGS,
  DEFAULT_ORDER_SETTINGS,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from "@/server/constants/businessSettings";

// Which customer-facing events this business wants a linked-portal customer
// notified about — see notification.service.js. Every flag defaults true so
// this feature doesn't silently mute notifications that were already firing
// unconditionally before Business Settings existed.
const notificationPreferencesSchema = new mongoose.Schema(
  {
    orderCreated: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.orderCreated,
    },
    orderAssigned: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.orderAssigned,
    },
    deliveryStarted: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.deliveryStarted,
    },
    deliveryArrived: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.deliveryArrived,
    },
    deliveryCompleted: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.deliveryCompleted,
    },
    deliveryAttemptFailed: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.deliveryAttemptFailed,
    },
    paymentReceived: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.paymentReceived,
    },
    paymentFailed: {
      type: Boolean,
      default: DEFAULT_NOTIFICATION_PREFERENCES.paymentFailed,
    },
  },
  { _id: false }
);

// Real, enforced configuration — see order.service.js (payment-method
// gating, deliveryFee default, minOrderAmount, max delivery distance) and
// deliveryExecution.service.js (otpRequired/photoRequired/signatureRequired)
// for where each field is actually read, not just stored.
const deliverySettingsSchema = new mongoose.Schema(
  {
    deliveryFee: {
      type: Number,
      default: DEFAULT_DELIVERY_SETTINGS.deliveryFee,
      min: 0,
    },
    // null = not enforced ("if supported" per this feature's own wording —
    // a business with no configured limit, or a delivery address with no
    // captured coordinates, simply skips the check; see order.service.js).
    maxDeliveryDistanceKm: {
      type: Number,
      default: DEFAULT_DELIVERY_SETTINGS.maxDeliveryDistanceKm,
      min: 0,
    },
    codEnabled: { type: Boolean, default: DEFAULT_DELIVERY_SETTINGS.codEnabled },
    onlinePaymentEnabled: {
      type: Boolean,
      default: DEFAULT_DELIVERY_SETTINGS.onlinePaymentEnabled,
    },
    otpRequired: { type: Boolean, default: DEFAULT_DELIVERY_SETTINGS.otpRequired },
    photoRequired: { type: Boolean, default: DEFAULT_DELIVERY_SETTINGS.photoRequired },
    signatureRequired: {
      type: Boolean,
      default: DEFAULT_DELIVERY_SETTINGS.signatureRequired,
    },
    customerNotificationPreferences: {
      type: notificationPreferencesSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

// See orderStateMachine.service.js (cancellationWindowMinutes,
// disallowCancellationAfterDispatch), deliveryAssignment.service.js
// (maxRetryAttempts), and order.service.js (orderNumberPrefix/Padding,
// minOrderAmount) for enforcement.
const orderSettingsSchema = new mongoose.Schema(
  {
    orderNumberPrefix: {
      type: String,
      default: DEFAULT_ORDER_SETTINGS.orderNumberPrefix,
      trim: true,
      uppercase: true,
    },
    orderNumberPadding: {
      type: Number,
      default: DEFAULT_ORDER_SETTINGS.orderNumberPadding,
      min: 3,
      max: 10,
    },
    minOrderAmount: {
      type: Number,
      default: DEFAULT_ORDER_SETTINGS.minOrderAmount,
      min: 0,
    },
    // null = no time limit.
    cancellationWindowMinutes: {
      type: Number,
      default: DEFAULT_ORDER_SETTINGS.cancellationWindowMinutes,
      min: 0,
    },
    disallowCancellationAfterDispatch: {
      type: Boolean,
      default: DEFAULT_ORDER_SETTINGS.disallowCancellationAfterDispatch,
    },
    // null = unlimited retries.
    maxRetryAttempts: {
      type: Number,
      default: DEFAULT_ORDER_SETTINGS.maxRetryAttempts,
      min: 1,
    },
  },
  { _id: false }
);

// Which capabilities a BUSINESS_MANAGER has — checked by
// server/middleware/withPermission.js. Never consulted for BUSINESS_OWNER
// (always full access) or any other role.
const staffPermissionsSchema = new mongoose.Schema(
  {
    manageOrders: { type: Boolean, default: DEFAULT_STAFF_PERMISSIONS.manageOrders },
    manageCustomers: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.manageCustomers,
    },
    manageDeliveryStaff: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.manageDeliveryStaff,
    },
    assignDeliveries: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.assignDeliveries,
    },
    manageComplaints: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.manageComplaints,
    },
    managePayments: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.managePayments,
    },
    viewAnalytics: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.viewAnalytics,
    },
    viewAuditLog: {
      type: Boolean,
      default: DEFAULT_STAFF_PERMISSIONS.viewAuditLog,
    },
  },
  { _id: false }
);

const businessSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    businessType: { type: String, enum: BUSINESS_TYPES, default: "OTHER" },
    logoUrl: { type: String, trim: true, default: null },
    website: { type: String, trim: true, default: null },
    // Not required at the schema level: registration creates Business and
    // its owner's User document in one transaction, and the owner can only
    // be linked back once that User exists (chicken-and-egg on the very
    // first write). "Every business must have an owner" is a service-layer
    // invariant, not a schema-level one.
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    contactEmail: { type: String, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true },
    address: addressSchema,
    isActive: { type: Boolean, default: true },
    deliverySettings: { type: deliverySettingsSchema, default: () => ({}) },
    orderSettings: { type: orderSettingsSchema, default: () => ({}) },
    staffPermissions: { type: staffPermissionsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

// Business is the tenant root, not a tenant-owned collection — no
// businessId field and no tenantScope plugin here.

export const Business =
  mongoose.models.Business || mongoose.model("Business", businessSchema);
