import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import {
  NOTIFICATION_TYPE_VALUES,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_CHANNEL_VALUES,
  NOTIFICATION_STATUS,
  NOTIFICATION_STATUS_VALUES,
} from "@/server/constants/notification";

const notificationSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    recipientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: { type: String, enum: NOTIFICATION_TYPE_VALUES, required: true },
    channel: {
      type: String,
      enum: NOTIFICATION_CHANNEL_VALUES,
      default: NOTIFICATION_CHANNEL.IN_APP,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    // Delivery status of the notification itself (did the SMS/email actually
    // send), separate from isRead (did the recipient see it in-app).
    status: {
      type: String,
      enum: NOTIFICATION_STATUS_VALUES,
      default: NOTIFICATION_STATUS.PENDING,
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({
  businessId: 1,
  recipientUserId: 1,
  isRead: 1,
  createdAt: -1,
});
// Notification center listing without an isRead filter, and its type filter
// (notification.service.js's listMyNotifications) — a compound index can't
// support a sort/range unless the fields before it are all equality-bound,
// so isRead-omitted and type-filtered queries need their own indexes rather
// than partially matching the one above.
notificationSchema.index({ businessId: 1, recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ businessId: 1, recipientUserId: 1, type: 1, createdAt: -1 });

notificationSchema.plugin(tenantScope);

export const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
