import { z } from "zod";
import { ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { PAYMENT_METHOD_VALUES } from "@/server/constants/paymentMethod";
import { PAYMENT_STATUS_VALUES } from "@/server/constants/paymentStatus";
import { PROOF_IMAGE_DATA_URI_PATTERN } from "@/server/utils/proofImage";

const emptyToUndefined = (value) => (value === "" ? undefined : value);
const latitudeSchema = z.coerce.number().min(-90).max(90);
const longitudeSchema = z.coerce.number().min(-180).max(180);

const notesSchema = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(2000).optional()
);

/**
 * Deliberately separate from customer.validation.js's addressInputSchema —
 * an order's deliveryAddress is an immutable point-in-time snapshot
 * (Order.model.js), not a live, editable Customer.addresses entry, so
 * `label`/`isDefault` (meaningful only for a saved address book) are
 * dropped; `landmark` is kept since it's genuinely useful delivery
 * guidance and the shared addressSchema already supports it.
 */
export const orderAddressInputSchema = z.object({
  line1: z.string().trim().min(1, "Address line is required"),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().trim().optional(),
  postalCode: z.string().trim().optional(),
  landmark: z.string().trim().max(200).optional(),
  latitude: z.preprocess(emptyToUndefined, latitudeSchema.optional()),
  longitude: z.preprocess(emptyToUndefined, longitudeSchema.optional()),
});

export const orderItemInputSchema = z.object({
  name: z.string().trim().min(1, "Item name is required").max(200),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
  notes: z.preprocess(emptyToUndefined, z.string().trim().max(500).optional()),
});

export const createOrderSchema = z
  .object({
    customerId: z.string().trim().min(1, "Customer is required"),
    deliveryAddress: orderAddressInputSchema,
    items: z.array(orderItemInputSchema).min(1, "Add at least one item").max(50),
    // No .default(0) — omitted means "use the business's configured default
    // delivery fee" (order.service.js's createOrder), not "explicitly free."
    deliveryFee: z.coerce.number().min(0).optional(),
    discount: z.coerce.number().min(0).default(0),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
    notes: notesSchema,
  })
  .superRefine((data, ctx) => {
    const subtotal = data.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    );
    if (data.discount > subtotal + (data.deliveryFee ?? 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["discount"],
        message: "Discount cannot exceed the subtotal plus delivery fee",
      });
    }
  });

/**
 * The AI ordering assistant's create_order tool input — same item/address
 * shape as createOrderSchema, but with customerId dropped (the route
 * resolves it server-side via resolveOwnCustomer, never trusting a client-
 * or model-supplied id) and deliveryFee/discount dropped entirely (both are
 * business-controlled; omitting them lets order.service.js's createOrder
 * fall back to the business's configured default fee and a zero discount,
 * same as a staff-created order that doesn't set them).
 */
export const aiCreateOrderInputSchema = z.object({
  deliveryAddress: orderAddressInputSchema,
  items: z.array(orderItemInputSchema).min(1, "Add at least one item").max(50),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
  notes: notesSchema,
});

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.enum([...ORDER_STATUS_VALUES, "ALL"]).default("ALL"),
  paymentStatus: z.enum([...PAYMENT_STATUS_VALUES, "ALL"]).default("ALL"),
  deliveryStaffId: z.preprocess(
    emptyToUndefined,
    z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid delivery executive id").optional()
  ),
  amountMin: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
  amountMax: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortBy: z.enum(["createdAt", "totalAmount", "orderNumber"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const changeOrderStatusSchema = z.object({
  toStatus: z.enum(ORDER_STATUS_VALUES),
  // Optimistic-concurrency guard (PROGRESS.md architecture #5) — when sent,
  // the transition is refused if the order's current status has moved on
  // since the client last read it.
  expectedStatus: z.enum(ORDER_STATUS_VALUES).optional(),
  note: notesSchema,
});

export const updatePaymentStatusSchema = z.object({
  status: z.enum(PAYMENT_STATUS_VALUES),
});

export const assignDeliveryStaffSchema = z.object({
  deliveryStaffId: z.string().trim().min(1, "Select a delivery executive"),
});

/**
 * Business Owner/Manager retrying a DELIVERY_ATTEMPTED order
 * (deliveryAssignment.service.js's retryDelivery) — covers both "schedule
 * retry" and "reassign delivery executive" from a single request:
 * deliveryStaffId omitted keeps the currently-assigned executive (schedule
 * retry), a different id reassigns. scheduledAt is optional, informational
 * metadata only (see Delivery.model.js's scheduledRetryAt comment) — not a
 * guarantee anything happens automatically at that time.
 */
export const retryDeliverySchema = z
  .object({
    deliveryStaffId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    scheduledAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    note: notesSchema,
  })
  .superRefine((data, ctx) => {
    // A minute of slack for clock skew between client and server.
    if (data.scheduledAt && data.scheduledAt.getTime() < Date.now() - 60_000) {
      ctx.addIssue({
        code: "custom",
        path: ["scheduledAt"],
        message: "Scheduled time must be in the future",
      });
    }
  });

const correctionReasonSchema = z
  .string()
  .trim()
  .min(10, "Explain the reason for this correction (at least 10 characters)")
  .max(1000);

/**
 * The authorized administrative correction process for proof-of-delivery
 * data (order.service.js's correctProofOfDelivery) — one field per
 * request, a mandatory reason for the audit trail. GPS reuses this file's
 * own latitude/longitude schemas; photo/signature reuse the same data-URI
 * shape deliveryExecution.validation.js's capture schemas use.
 */
export const correctProofOfDeliverySchema = z.discriminatedUnion("field", [
  z.object({
    field: z.literal("gpsCoordinates"),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    reason: correctionReasonSchema,
  }),
  z.object({
    field: z.literal("photoStorageKey"),
    imageDataUri: z
      .string()
      .regex(PROOF_IMAGE_DATA_URI_PATTERN, "Must be a base64 JPEG/PNG/WebP data URI"),
    reason: correctionReasonSchema,
  }),
  z.object({
    field: z.literal("signatureStorageKey"),
    imageDataUri: z
      .string()
      .regex(PROOF_IMAGE_DATA_URI_PATTERN, "Must be a base64 JPEG/PNG/WebP data URI"),
    reason: correctionReasonSchema,
  }),
]);
