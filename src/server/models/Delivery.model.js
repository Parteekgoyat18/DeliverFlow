import mongoose from "mongoose";
import { ORDER_STATUS, ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { tenantScope } from "@/server/models/plugins/tenantScope";

const deliverySchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    // 1:1 with Order — created alongside it. See Order.model.js for why
    // Delivery is a separate collection rather than embedded fields.
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    assignedStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryStaff",
      default: null,
    },
    // Who performed the (re)assignment — Business Owner/Manager, never the
    // delivery executive themself. Overwritten on every reassignment, so it
    // always reflects who made the *current* assignment, not a full history.
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Denormalized copy of Order.status, kept for fast operational queries
    // ("all deliveries OUT_FOR_DELIVERY for driver X") without joining
    // Order on every read. Order.status stays authoritative; this field is
    // written by the same service call that changes Order.status, never
    // independently.
    status: {
      type: String,
      enum: ORDER_STATUS_VALUES,
      default: ORDER_STATUS.PENDING,
      required: true,
    },
    assignedAt: { type: Date },
    outForDeliveryAt: { type: Date },
    arrivedAt: { type: Date },
    deliveredAt: { type: Date },
    cancelledAt: { type: Date },
    attemptsCount: { type: Number, default: 0, min: 0 },
    // Informational only — recorded by deliveryAssignment.service.js's
    // retryDelivery when a manager schedules a retry for a future time.
    // Nothing automatically acts on this (no job scheduler exists in this
    // app); the executive still starts the delivery themselves when ready.
    // Cleared by orderStateMachine.service.js whenever the order actually
    // moves on (OUT_FOR_DELIVERY, a new DELIVERY_ATTEMPTED, or CANCELLED).
    scheduledRetryAt: { type: Date, default: null },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

deliverySchema.index({ businessId: 1, status: 1 });
deliverySchema.index({ businessId: 1, assignedStaffId: 1, status: 1 });
// Average-delivery-time analytics (analytics.service.js) matches DELIVERED
// deliveries by createdAt range (Delivery.createdAt ≈ Order.createdAt —
// both are created together, see the orderId comment above).
deliverySchema.index({ businessId: 1, status: 1, createdAt: 1 });

deliverySchema.plugin(tenantScope);

export const Delivery =
  mongoose.models.Delivery || mongoose.model("Delivery", deliverySchema);
