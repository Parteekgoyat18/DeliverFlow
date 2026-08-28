import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import { INVOICE_STATUS_VALUES } from "@/server/constants/invoiceStatus";

const invoiceSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    // References Order rather than being referenced by it — an invoice is
    // generated after the order exists, unlike Delivery/Payment which are
    // created together with it. See Order.model.js. Unique so a given order
    // can only ever back one invoice (invoice.service.js's hard "no
    // duplicate invoices for the same order" requirement).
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
    // 1:1 with Order (same as Payment itself), carried here too so an
    // invoice's payment method/status can be resolved with a single
    // tenant-scoped lookup instead of going invoice -> order -> payment.
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
    },
    invoiceNumber: { type: String, required: true, trim: true },
    // Snapshotted from the order at generation time — an invoice is a
    // financial record and must not silently change if anything about the
    // order were ever editable later, even though Order's own copies of
    // these fields are already immutable post-creation today.
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0, default: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    // No tax computation exists in this app (no configurable tax rate) —
    // always 0 unless a future feature sets it explicitly. Kept as its own
    // field since it's an invoice-specific concept Order has no equivalent
    // of, per this feature's "tax if applicable" requirement.
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: INVOICE_STATUS_VALUES,
      default: "DRAFT",
      required: true,
    },
    issuedAt: { type: Date },
  },
  { timestamps: true }
);

invoiceSchema.index({ businessId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ businessId: 1, customerId: 1, createdAt: -1 });
invoiceSchema.index({ businessId: 1, status: 1 });
// Invoices list's default sort (invoice.service.js's listInvoices) — no
// existing index led with businessId+createdAt alone.
invoiceSchema.index({ businessId: 1, createdAt: -1 });

invoiceSchema.plugin(tenantScope);

export const Invoice =
  mongoose.models.Invoice || mongoose.model("Invoice", invoiceSchema);
