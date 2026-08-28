import mongoose from "mongoose";
import { geoPointSchema } from "@/server/models/shared/geoPoint.schema";
import { tenantScope } from "@/server/models/plugins/tenantScope";

const otpSchema = new mongoose.Schema(
  {
    // bcrypt hash, never plaintext (select:false is defense-in-depth on
    // top of that, not the primary protection it used to be).
    codeHash: { type: String, select: false },
    expiresAt: { type: Date },
    verifiedAt: { type: Date },
    // Wrong-code count against the *current* code — reset to 0 every time
    // a fresh code is issued. Locks verification out once it reaches
    // OTP_MAX_ATTEMPTS (deliveryExecution.service.js).
    attempts: { type: Number, default: 0 },
    // Anchors the resend cooldown (OTP_RESEND_COOLDOWN_SECONDS) so
    // "mark arrived" can't be spammed to endlessly re-notify the customer.
    lastIssuedAt: { type: Date },
  },
  { _id: false }
);

const correctionSchema = new mongoose.Schema(
  {
    correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    correctedAt: { type: Date, default: Date.now },
    field: {
      type: String,
      enum: ["photoStorageKey", "signatureStorageKey", "gpsCoordinates"],
      required: true,
    },
    reason: { type: String, required: true, trim: true },
    previousValue: { type: mongoose.Schema.Types.Mixed },
    newValue: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false }
);

const proofOfDeliverySchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    // 1:1 with Delivery — created when the completion flow starts (arrival),
    // filled in progressively as OTP/photo/signature/GPS are captured.
    deliveryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Delivery",
      required: true,
      unique: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    capturedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryStaff",
      required: true,
    },
    otp: otpSchema,
    // Opaque storage keys (Cloudinary public_id, or a local-disk relative
    // path in dev), never a URL — URLs are short-lived and generated fresh
    // on every read by storage.service.js's getSignedProofAssetUrl, never
    // persisted. Never a raw local disk path served statically either way.
    photoStorageKey: { type: String, trim: true },
    signatureStorageKey: { type: String, trim: true },
    photoCapturedAt: { type: Date },
    signatureCapturedAt: { type: Date },
    gpsCoordinates: geoPointSchema,
    // From the browser Geolocation API's coords.accuracy — required to be
    // within GPS_MAX_ACCURACY_METERS at capture time (server-enforced).
    gpsAccuracyMeters: { type: Number },
    // Server-stamped the moment the GPS request lands — never trusts a
    // client-supplied capture time.
    gpsCapturedAt: { type: Date },
    completedAt: { type: Date },
    // Append-only audit trail for the administrative correction process —
    // the only way proof fields can change after completedAt is set.
    corrections: { type: [correctionSchema], default: [] },
  },
  { timestamps: true }
);

proofOfDeliverySchema.plugin(tenantScope);

export const ProofOfDelivery =
  mongoose.models.ProofOfDelivery ||
  mongoose.model("ProofOfDelivery", proofOfDeliverySchema);
