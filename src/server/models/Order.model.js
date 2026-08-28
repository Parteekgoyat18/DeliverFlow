import mongoose from "mongoose";
import { ORDER_STATUS, ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { addressSchema } from "@/server/models/shared/address.schema";
import { tenantScope } from "@/server/models/plugins/tenantScope";

const orderItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    orderNumber: { type: String, required: true, trim: true },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    // Denormalized for quick "orders assigned to executive X" reads even
    // though the full operational record lives on Delivery.
    deliveryStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryStaff",
      default: null,
    },
    // Delivery and Payment are created together with the Order (in one
    // transaction, Phase 1 service layer), so both are required from the
    // start — unlike Invoice, which is generated later and references the
    // Order instead of being referenced by it.
    deliveryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Delivery",
      required: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "An order needs at least one item.",
      },
    },
    // subtotal = sum(item.quantity * item.unitPrice), stored rather than
    // recomputed on every read so a later price change elsewhere can never
    // retroactively alter a placed order's numbers.
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0, default: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    // totalAmount = subtotal + deliveryFee - discount, also stored (not a
    // virtual) for the same reason, and because it's what Payment.amount
    // mirrors.
    totalAmount: { type: Number, required: true, min: 0 },
    // Single source of truth for the order lifecycle (PROGRESS.md
    // architecture #8) — only orderStateMachine.service.js (Phase 1/2,
    // not built yet) may change this in practice.
    status: {
      type: String,
      enum: ORDER_STATUS_VALUES,
      default: ORDER_STATUS.PENDING,
      required: true,
    },
    // Immutable snapshot taken at order time — Customer.addresses can
    // change or be deleted after the order ships.
    deliveryAddress: { type: addressSchema, required: true },
    notes: { type: String, trim: true },
    cancelReason: { type: String, trim: true },
  },
  { timestamps: true }
);

orderSchema.index({ businessId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ businessId: 1, status: 1, createdAt: -1 });
orderSchema.index({ businessId: 1, customerId: 1 });
orderSchema.index({ businessId: 1, deliveryStaffId: 1 });
// Delivery Executive's "My Deliveries" (active) / "Delivery History" tabs —
// deliveryExecution.service.js's listMyDeliveries filters exactly these four
// fields together and sorts by updatedAt; without status+updatedAt here,
// History grows into an in-memory sort over every order the executive has
// ever handled.
orderSchema.index({ businessId: 1, deliveryStaffId: 1, status: 1, updatedAt: -1 });
// Analytics (analytics.service.js) scopes almost every query to a
// businessId + createdAt range with no status prefix — status-distribution,
// orders-by-day, and executive-performance aggregates all lean on this.
orderSchema.index({ businessId: 1, createdAt: 1 });
// Orders list's amount-range filter/sort (order.service.js's listOrders).
orderSchema.index({ businessId: 1, totalAmount: 1 });

orderSchema.plugin(tenantScope);

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
