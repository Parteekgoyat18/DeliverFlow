import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import { geoPointSchema } from "@/server/models/shared/geoPoint.schema";
import {
  DELIVERY_STAFF_STATUS,
  DELIVERY_STAFF_STATUS_VALUES,
} from "@/server/constants/deliveryStaffStatus";
import { AVAILABILITY, AVAILABILITY_VALUES } from "@/server/constants/availability";

// Kept for a later delivery-execution phase (order assignment needs to know
// how staff travel) — not surfaced by Delivery Staff Management yet.
const VEHICLE_TYPES = ["BIKE", "SCOOTER", "BICYCLE", "VAN", "CAR", "ON_FOOT"];

const deliveryStaffSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    // 1:1 extension of a User (role DELIVERY_EXECUTIVE) — name/email/phone
    // and login credentials live on User (PROGRESS.md architecture #4);
    // this collection holds operational staff-profile fields only.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    employeeCode: { type: String, required: true, trim: true },
    profilePhotoUrl: { type: String, trim: true },
    vehicleType: { type: String, enum: VEHICLE_TYPES },
    vehicleNumber: { type: String, trim: true },
    status: {
      type: String,
      enum: DELIVERY_STAFF_STATUS_VALUES,
      default: DELIVERY_STAFF_STATUS.ACTIVE,
    },
    availability: {
      type: String,
      enum: AVAILABILITY_VALUES,
      default: AVAILABILITY.OFFLINE,
    },
    joinedAt: { type: Date, default: Date.now },
    // Phase 5 (Live Tracking): the executive's latest known position, not a
    // location history — a fresh ping (tracking.service.js's
    // updateMyLocation) simply overwrites these three fields. This is
    // intentionally a single denormalized "current" reading rather than a
    // separate append-only collection: an executive can be OUT_FOR_DELIVERY
    // on more than one order at once (batch deliveries), so one physical
    // position naturally applies to all of their currently-active
    // deliveries — there's no per-order location to keep separately.
    // Never populated while the executive has no active delivery (enforced
    // server-side in tracking.service.js, not just by the client choosing
    // not to send updates).
    currentLocation: geoPointSchema,
    locationAccuracyMeters: { type: Number },
    locationUpdatedAt: { type: Date },
  },
  { timestamps: true }
);

deliveryStaffSchema.index({ businessId: 1, employeeCode: 1 }, { unique: true });
deliveryStaffSchema.index({ businessId: 1, status: 1 });
deliveryStaffSchema.index({ businessId: 1, availability: 1 });
// Delivery Staff list's joinedAt date-range filter/sort (deliveryStaff.service.js's listDeliveryExecutives).
deliveryStaffSchema.index({ businessId: 1, joinedAt: -1 });

deliveryStaffSchema.plugin(tenantScope);

export const DeliveryStaff =
  mongoose.models.DeliveryStaff || mongoose.model("DeliveryStaff", deliveryStaffSchema);
