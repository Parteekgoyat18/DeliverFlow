import { z } from "zod";
import { CUSTOMER_STATUS_VALUES } from "@/server/constants/customerStatus";

const latitudeSchema = z.coerce.number().min(-90).max(90);
const longitudeSchema = z.coerce.number().min(-180).max(180);
const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const addressInputSchema = z.object({
  label: z.string().trim().max(50).optional(),
  line1: z.string().trim().min(1, "Address line is required"),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().trim().optional(),
  postalCode: z.string().trim().optional(),
  latitude: z.preprocess(emptyToUndefined, latitudeSchema.optional()),
  longitude: z.preprocess(emptyToUndefined, longitudeSchema.optional()),
  isDefault: z.boolean().optional().default(false),
});

const nameSchema = z.string().trim().min(2, "Name is too short").max(120);
const phoneSchema = z.string().trim().min(6, "Enter a valid phone number").max(20);
const emailSchema = z.preprocess(
  emptyToUndefined,
  z.email("Enter a valid email").trim().optional()
);
const notesSchema = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(2000).optional()
);

export const createCustomerSchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema,
  notes: notesSchema,
  addresses: z.array(addressInputSchema).max(20).optional().default([]),
});

export const updateCustomerSchema = z.object({
  name: nameSchema.optional(),
  phone: phoneSchema.optional(),
  email: emailSchema,
  notes: notesSchema,
  addresses: z.array(addressInputSchema).max(20).optional(),
});

export const setCustomerStatusSchema = z.object({
  status: z.enum(CUSTOMER_STATUS_VALUES),
});

export const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).default("ALL"),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortBy: z.enum(["name", "createdAt"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});

export const listCustomerOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
