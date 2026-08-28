import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import { PAYMENT_METHOD_VALUES } from "@/server/constants/paymentMethod";
import { PAYMENT_STATUS, PAYMENT_STATUS_VALUES } from "@/server/constants/paymentStatus";
import {
  PAYMENT_TRANSACTION_TYPE_VALUES,
  PAYMENT_TRANSACTION_SOURCE_VALUES,
} from "@/server/constants/paymentTransaction";

// Cash on Delivery specifics. `expectedAmount` is a read-only snapshot of
// `Payment.amount` at collection time (never client-supplied) — the delivery
// executive's collect-cash request only ever carries `collectedAmount`, which
// is what makes "cannot change the order total" true by construction rather
// than by a runtime check.
const codDetailsSchema = new mongoose.Schema(
  {
    expectedAmount: { type: Number, min: 0 },
    collectedAmount: { type: Number, min: 0 },
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    collectedAt: { type: Date },
  },
  { _id: false }
);

// Razorpay gateway lifecycle for this order's payment. `gatewayOrderId` is
// created once (initiateOnlinePayment) and reused across retry attempts
// within the same checkout session — Razorpay itself supports multiple
// payment attempts against one order. Success/failure reference ids live on
// the top-level `gateway`/`gatewayTransactionId`/`paidAt` fields shared with
// COD, since those are the fields the rest of the app (dashboard, order
// list filters) already reads regardless of payment method.
const onlineDetailsSchema = new mongoose.Schema(
  {
    gatewayOrderId: { type: String, trim: true },
    initiatedAt: { type: Date },
    verifiedAt: { type: Date },
    cancelledAt: { type: Date },
    failureReason: { type: String, trim: true },
    failureCode: { type: String, trim: true },
  },
  { _id: false }
);

// Append-only audit log of every gateway interaction and COD collection —
// what proves "handle duplicate callbacks/webhooks" and "store appropriate
// transaction/reference ids" rather than just the final settled state.
const paymentTransactionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: PAYMENT_TRANSACTION_TYPE_VALUES, required: true },
    source: { type: String, enum: PAYMENT_TRANSACTION_SOURCE_VALUES, required: true },
    gatewayOrderId: { type: String, trim: true },
    gatewayPaymentId: { type: String, trim: true },
    // Webhook dedupe key (Razorpay event id, or a synthesized
    // `${event}:${paymentId}` fallback) — see payment.service.js.
    eventId: { type: String, trim: true },
    amount: { type: Number },
    note: { type: String, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    // 1:1 with Order — created alongside it (COD starts PENDING immediately;
    // ONLINE starts PENDING until the gateway confirms).
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    method: { type: String, enum: PAYMENT_METHOD_VALUES, required: true },
    status: {
      type: String,
      enum: PAYMENT_STATUS_VALUES,
      default: PAYMENT_STATUS.PENDING,
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR", uppercase: true, trim: true },
    // Gateway reference for ONLINE payments (the captured Razorpay payment
    // id) once paid; collector's reference/note for COD. COD retry attempts
    // and online gateway attempts are both modeled as status
    // transitions/transactions on this single document, not multiple
    // Payment docs — one Order, one Payment.
    gatewayTransactionId: { type: String, trim: true },
    gateway: { type: String, trim: true },
    paidAt: { type: Date },
    cod: { type: codDetailsSchema, default: undefined },
    online: { type: onlineDetailsSchema, default: undefined },
    transactions: { type: [paymentTransactionSchema], default: [] },
  },
  { timestamps: true }
);

paymentSchema.index({ businessId: 1, status: 1 });
// Payments list's default sort (payment.service.js's PAYMENT_DEFAULT_SORT,
// createdAt desc) — without this, the unfiltered/default view collscans
// the tenant's whole payment history to sort in memory.
paymentSchema.index({ businessId: 1, createdAt: -1 });
// Globally unique, not per-business — a gateway transaction id is unique
// across the whole gateway account, not scoped to a tenant.
paymentSchema.index({ gatewayTransactionId: 1 }, { unique: true, sparse: true });
// Revenue/COD analytics (analytics.service.js) filter PAID payments by
// paidAt range — status first since it's the more selective equality match.
paymentSchema.index({ businessId: 1, status: 1, paidAt: 1 });
// Payments list's amount-range filter/sort (payment.service.js's listPayments).
paymentSchema.index({ businessId: 1, amount: 1 });

paymentSchema.plugin(tenantScope);

export const Payment =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
