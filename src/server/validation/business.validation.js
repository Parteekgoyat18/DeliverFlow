import { z } from "zod";
import { BUSINESS_TYPES } from "@/lib/businessTypes";
import { STAFF_PERMISSION_VALUES } from "@/server/constants/businessSettings";

const emptyToUndefined = (value) => (value === "" ? undefined : value);
const emptyToNull = (value) => (value === "" ? null : value);
const latitudeSchema = z.coerce.number().min(-90).max(90);
const longitudeSchema = z.coerce.number().min(-180).max(180);

/**
 * Deliberately separate from customer/order's address input schemas — this
 * is the business's own single location (used as the reference point for
 * "maximum delivery distance"), not an editable address book entry or an
 * order snapshot.
 */
const businessAddressInputSchema = z.object({
  line1: z.string().trim().min(1, "Address line is required"),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().trim().optional(),
  postalCode: z.string().trim().optional(),
  latitude: z.preprocess(emptyToUndefined, latitudeSchema.optional()),
  longitude: z.preprocess(emptyToUndefined, longitudeSchema.optional()),
});

/**
 * Business Profile — every field optional (a partial PATCH), Business Owner
 * only (server/middleware/withRole gates the route to BUSINESS_OWNER, not
 * Manager — this counts as an "Owner-level setting" per this feature's own
 * "do not allow a Manager to modify Owner-level settings" requirement).
 */
export const updateBusinessProfileSchema = z.object({
  name: z.string().trim().min(1, "Business name is required").max(200).optional(),
  businessType: z.enum(BUSINESS_TYPES).optional(),
  logoUrl: z.preprocess(
    emptyToNull,
    z.url("Enter a valid URL").trim().nullable().optional()
  ),
  website: z.preprocess(
    emptyToNull,
    z.url("Enter a valid URL").trim().nullable().optional()
  ),
  phone: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
  email: z.preprocess(
    emptyToNull,
    z.email("Enter a valid email").trim().nullable().optional()
  ),
  address: businessAddressInputSchema.nullable().optional(),
});

export const updateDeliverySettingsSchema = z
  .object({
    deliveryFee: z.coerce.number().min(0).optional(),
    maxDeliveryDistanceKm: z.preprocess(
      emptyToNull,
      z.coerce.number().min(0).nullable().optional()
    ),
    codEnabled: z.boolean().optional(),
    onlinePaymentEnabled: z.boolean().optional(),
    otpRequired: z.boolean().optional(),
    photoRequired: z.boolean().optional(),
    signatureRequired: z.boolean().optional(),
    customerNotificationPreferences: z
      .object({
        orderCreated: z.boolean().optional(),
        orderAssigned: z.boolean().optional(),
        deliveryStarted: z.boolean().optional(),
        deliveryArrived: z.boolean().optional(),
        deliveryCompleted: z.boolean().optional(),
        deliveryAttemptFailed: z.boolean().optional(),
        paymentReceived: z.boolean().optional(),
        paymentFailed: z.boolean().optional(),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.codEnabled === false && data.onlinePaymentEnabled === false) {
      ctx.addIssue({
        code: "custom",
        path: ["codEnabled"],
        message: "At least one payment method (COD or online) must stay available",
      });
    }
  });

export const updateOrderSettingsSchema = z.object({
  orderNumberPrefix: z
    .string()
    .trim()
    .min(1, "Prefix is required")
    .max(10)
    .regex(/^[A-Za-z0-9]+$/, "Letters and numbers only")
    .optional(),
  orderNumberPadding: z.coerce.number().int().min(3).max(10).optional(),
  minOrderAmount: z.coerce.number().min(0).optional(),
  cancellationWindowMinutes: z.preprocess(
    emptyToNull,
    z.coerce.number().int().min(0).nullable().optional()
  ),
  disallowCancellationAfterDispatch: z.boolean().optional(),
  maxRetryAttempts: z.preprocess(
    emptyToNull,
    z.coerce.number().int().min(1).nullable().optional()
  ),
});

/**
 * Every key must be one of the recognized capability flags — an unknown key
 * (typo, stale client) is rejected rather than silently stored, since a
 * silently-ignored permission key could give a Business Owner a false sense
 * that a capability was actually restricted.
 */
export const updateStaffPermissionsSchema = z
  .object(Object.fromEntries(STAFF_PERMISSION_VALUES.map((key) => [key, z.boolean()])))
  .partial();
