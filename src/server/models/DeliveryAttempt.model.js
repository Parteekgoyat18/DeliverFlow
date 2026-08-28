import mongoose from "mongoose";
import { geoPointSchema } from "@/server/models/shared/geoPoint.schema";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import {
  DELIVERY_ATTEMPT_REASON_VALUES,
  DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES,
} from "@/server/constants/deliveryAttempt";
import { ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";

const deliveryAttemptSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    deliveryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Delivery",
      required: true,
    },
    // Denormalized — lets attempt lookups skip a join back through Delivery.
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    deliveryStaffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryStaff",
      required: true,
    },
    attemptNumber: { type: Number, required: true, min: 1 },
    reason: { type: String, enum: DELIVERY_ATTEMPT_REASON_VALUES, required: true },
    // Mandatory-vs-optional per reason is enforced at the validation layer
    // (deliveryExecution.validation.js's reportDeliveryFailureSchema) —
    // DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES is the shared source of truth
    // for which reasons need one.
    notes: { type: String, trim: true },
    // Domain event time, distinct from createdAt (record-write time) — a
    // mobile app logging offline can sync an attempt after the fact.
    attemptedAt: { type: Date, required: true, default: Date.now },
    location: geoPointSchema, // optional — "location when available"
    locationAccuracyMeters: { type: Number, min: 0 },
    // Opaque storage.service.js key for optional photo evidence — never a
    // direct URL (same "signed URL generated fresh on every read" posture as
    // ProofOfDelivery's photoStorageKey).
    evidencePhotoStorageKey: { type: String },
    // The order's status immediately before this attempt (OUT_FOR_DELIVERY
    // or ARRIVED in practice) — kept on the attempt record itself so the
    // full history stays readable even after later attempts/retries move
    // the order through other statuses.
    previousStatus: { type: String, enum: ORDER_STATUS_VALUES, required: true },
  },
  { timestamps: true }
);

deliveryAttemptSchema.index(
  { businessId: 1, deliveryId: 1, attemptNumber: 1 },
  { unique: true }
);
deliveryAttemptSchema.index({ businessId: 1, deliveryStaffId: 1 });
// Failure-reason analytics (analytics.service.js) scans by businessId +
// attemptedAt range, grouped by reason.
deliveryAttemptSchema.index({ businessId: 1, attemptedAt: 1 });

deliveryAttemptSchema.plugin(tenantScope);

export const DeliveryAttempt =
  mongoose.models.DeliveryAttempt ||
  mongoose.model("DeliveryAttempt", deliveryAttemptSchema);
