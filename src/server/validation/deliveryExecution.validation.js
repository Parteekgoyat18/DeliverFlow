import { z } from "zod";
import { OTP_LENGTH } from "@/server/constants/otp";
import { PHOTO_MAX_BYTES, SIGNATURE_MAX_BYTES } from "@/server/constants/proofOfDelivery";
import { PROOF_IMAGE_DATA_URI_PATTERN } from "@/server/utils/proofImage";
import {
  DELIVERY_ATTEMPT_REASON_VALUES,
  DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES,
} from "@/server/constants/deliveryAttempt";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const listMyDeliveriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  scope: z.enum(["ACTIVE", "HISTORY"]).default("ACTIVE"),
});

export const verifyDeliveryOtpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Enter the ${OTP_LENGTH}-digit code`),
});

// Base64 inflates ~4/3 over raw bytes — cap the encoded string a little
// above that so a legitimately-sized image never gets rejected by the
// string-length check before decodeProofImage's byte-accurate check runs.
function dataUriSchema(maxBytes) {
  return z
    .string()
    .min(1)
    .max(Math.ceil((maxBytes * 4) / 3) + 200)
    .regex(PROOF_IMAGE_DATA_URI_PATTERN, "Must be a base64 JPEG/PNG/WebP data URI");
}

export const captureProofPhotoSchema = z.object({
  imageDataUri: dataUriSchema(PHOTO_MAX_BYTES),
});

export const captureProofSignatureSchema = z.object({
  imageDataUri: dataUriSchema(SIGNATURE_MAX_BYTES),
});

// Deliberately no timestamp/capturedAt field — even if a client sends one,
// it's silently dropped by zod and never reaches the service. The server
// always stamps its own capture time (deliveryExecution.service.js).
export const captureGpsSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracyMeters: z.coerce.number().min(0).max(10000),
});

/**
 * A Delivery Executive reporting a failed delivery attempt
 * (deliveryExecution.service.js's reportDeliveryFailure). Notes and photo
 * evidence are optional in general — "optional/mandatory depending on the
 * selected reason" is enforced below: DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES
 * (currently just OTHER) requires a real explanation since the reason enum
 * alone tells you nothing about what actually happened. GPS fields mirror
 * captureGpsSchema's shape but are optional here — "location when available",
 * matching DeliveryAttempt.model.js's own geoPointSchema comment.
 */
export const reportDeliveryFailureSchema = z
  .object({
    reason: z.enum(DELIVERY_ATTEMPT_REASON_VALUES),
    notes: z.preprocess(emptyToUndefined, z.string().trim().max(1000).optional()),
    evidenceImageDataUri: z.preprocess(
      emptyToUndefined,
      dataUriSchema(PHOTO_MAX_BYTES).optional()
    ),
    latitude: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(-90).max(90).optional()
    ),
    longitude: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(-180).max(180).optional()
    ),
    accuracyMeters: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(0).max(10000).optional()
    ),
  })
  .superRefine((data, ctx) => {
    if (
      DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES.includes(data.reason) &&
      (!data.notes || data.notes.length < 5)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["notes"],
        message: "Please describe what happened (at least 5 characters)",
      });
    }
    if ((data.latitude == null) !== (data.longitude == null)) {
      ctx.addIssue({
        code: "custom",
        path: ["longitude"],
        message: "Both latitude and longitude are required together",
      });
    }
  });
