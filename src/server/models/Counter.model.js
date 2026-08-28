import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";

/**
 * Backs atomic, per-business sequence generation (currently just
 * order.service.js's human-readable orderNumber). `key` lets one business
 * have multiple independent sequences later without a new collection.
 */
const counterSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    key: { type: String, required: true, trim: true },
    value: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

counterSchema.index({ businessId: 1, key: 1 }, { unique: true });

counterSchema.plugin(tenantScope);

export const Counter =
  mongoose.models.Counter || mongoose.model("Counter", counterSchema);
