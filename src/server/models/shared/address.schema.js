import mongoose from "mongoose";
import { geoPointSchema } from "@/server/models/shared/geoPoint.schema";

/**
 * Shared shape for a physical address. Used both as a live, editable entry
 * in Customer.addresses and as an immutable snapshot on Order.deliveryAddress
 * (label/isDefault are meaningless on the Order copy but harmless to carry).
 */
export const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    postalCode: { type: String, trim: true },
    landmark: { type: String, trim: true },
    geo: geoPointSchema,
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);
