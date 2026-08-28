import { z } from "zod";
import { DELIVERY_STAFF_STATUS_VALUES } from "@/server/constants/deliveryStaffStatus";
import { AVAILABILITY_VALUES } from "@/server/constants/availability";
import { passwordSchema } from "@/server/validation/auth.validation";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

const nameSchema = z.string().trim().min(2, "Name is too short").max(120);
const phoneSchema = z.string().trim().min(6, "Enter a valid phone number").max(20);
const emailSchema = z.email("Enter a valid email").trim();
const employeeCodeSchema = z.string().trim().min(1, "Employee ID is required").max(40);
const profilePhotoUrlSchema = z.preprocess(
  emptyToUndefined,
  z.url("Enter a valid URL").trim().optional()
);
const joinedAtSchema = z.preprocess(emptyToUndefined, z.coerce.date().optional());

export const createDeliveryStaffSchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema,
  password: passwordSchema,
  employeeCode: employeeCodeSchema,
  profilePhotoUrl: profilePhotoUrlSchema,
  joinedAt: joinedAtSchema,
});

export const updateDeliveryStaffSchema = z.object({
  name: nameSchema.optional(),
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
  employeeCode: employeeCodeSchema.optional(),
  profilePhotoUrl: profilePhotoUrlSchema,
  joinedAt: joinedAtSchema,
});

export const setDeliveryStaffStatusSchema = z.object({
  status: z.enum(DELIVERY_STAFF_STATUS_VALUES),
});

export const setDeliveryStaffAvailabilitySchema = z.object({
  availability: z.enum(AVAILABILITY_VALUES),
});

export const listDeliveryStaffQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.enum([...DELIVERY_STAFF_STATUS_VALUES, "ALL"]).default("ALL"),
  availability: z.enum([...AVAILABILITY_VALUES, "ALL"]).default("ALL"),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortBy: z
    .enum(["createdAt", "joinedAt", "employeeCode", "completionRate", "totalDeliveries"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const listDeliveryHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
