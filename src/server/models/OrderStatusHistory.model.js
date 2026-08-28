import mongoose from "mongoose";
import { ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { tenantScope } from "@/server/models/plugins/tenantScope";

const orderStatusHistorySchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    fromStatus: { type: String, enum: ORDER_STATUS_VALUES, default: null },
    toStatus: { type: String, enum: ORDER_STATUS_VALUES, required: true },
    // "actor" — who made this transition happen. Required: every entry
    // must be attributable (hard requirement stated at the top of
    // PROGRESS.md: "every transition is recorded with timestamp + actor").
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: { type: String, trim: true },
  },
  // Append-only audit trail — no updatedAt, entries are never edited.
  { timestamps: { createdAt: true, updatedAt: false } }
);

orderStatusHistorySchema.index({ businessId: 1, orderId: 1, createdAt: 1 });

orderStatusHistorySchema.plugin(tenantScope);

export const OrderStatusHistory =
  mongoose.models.OrderStatusHistory ||
  mongoose.model("OrderStatusHistory", orderStatusHistorySchema);
