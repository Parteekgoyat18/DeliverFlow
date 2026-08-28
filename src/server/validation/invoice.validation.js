import { z } from "zod";
import { INVOICE_STATUS_VALUES } from "@/server/constants/invoiceStatus";
import { PAYMENT_STATUS_VALUES } from "@/server/constants/paymentStatus";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const listInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.enum([...INVOICE_STATUS_VALUES, "ALL"]).default("ALL"),
  paymentStatus: z.enum([...PAYMENT_STATUS_VALUES, "ALL"]).default("ALL"),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortBy: z
    .enum(["createdAt", "totalAmount", "issuedAt", "invoiceNumber"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const listMyInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum([...INVOICE_STATUS_VALUES, "ALL"]).default("ALL"),
});
