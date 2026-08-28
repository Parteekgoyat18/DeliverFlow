import { z } from "zod";
import { LOCATION_MAX_ACCURACY_METERS } from "@/server/constants/tracking";

// Mirrors deliveryExecution.validation.js's captureGpsSchema shape
// (latitude/longitude/accuracyMeters, server-coerced numbers, no client-
// supplied timestamp — tracking.service.js always stamps its own
// locationUpdatedAt). The accuracy ceiling is looser than proof-of-delivery
// GPS capture since this is a background, battery-conscious reading, not
// evidence — see the constant's own comment.
export const updateLocationSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracyMeters: z.coerce
    .number()
    .min(0)
    .max(LOCATION_MAX_ACCURACY_METERS * 10),
});
