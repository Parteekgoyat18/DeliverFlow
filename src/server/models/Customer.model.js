import mongoose from "mongoose";
import { addressSchema } from "@/server/models/shared/address.schema";
import { tenantScope } from "@/server/models/plugins/tenantScope";

const customerSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    addresses: { type: [addressSchema], default: [] },
    // Optional — most Customer records have no login. Set only if the
    // customer signs up for portal access (PROGRESS.md architecture #4).
    linkedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    notes: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

customerSchema.index({ businessId: 1, phone: 1 }, { unique: true });
customerSchema.index({ businessId: 1, name: 1 });
// Customers list's createdAt date-range filter/sort (customer.service.js's listCustomers).
customerSchema.index({ businessId: 1, createdAt: -1 });

customerSchema.plugin(tenantScope);

export const Customer =
  mongoose.models.Customer || mongoose.model("Customer", customerSchema);
