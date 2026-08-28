import { z } from "zod";
import { PAYMENT_METHOD_VALUES } from "@/server/constants/paymentMethod";
import { PAYMENT_STATUS_VALUES } from "@/server/constants/paymentStatus";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

// Deliberately the *only* field a delivery executive's collect-cash request
// can carry — `expectedAmount` is always derived server-side from
// Payment.amount (order.service.js's totalAmount), never accepted from the
// client, which is what makes "cannot change the order total" true by
// construction (payment.service.js's recordCodCollection).
export const collectCodSchema = z.object({
  collectedAmount: z.coerce.number().min(0, "Collected amount cannot be negative"),
});

export const verifyOnlinePaymentSchema = z.object({
  gatewayOrderId: z.string().trim().min(1, "gatewayOrderId is required"),
  gatewayPaymentId: z.string().trim().min(1, "gatewayPaymentId is required"),
  signature: z.string().trim().min(1, "signature is required"),
});

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  method: z.enum([...PAYMENT_METHOD_VALUES, "ALL"]).default("ALL"),
  status: z.enum([...PAYMENT_STATUS_VALUES, "ALL"]).default("ALL"),
  amountMin: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
  amountMax: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortBy: z.enum(["createdAt", "amount", "paidAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
