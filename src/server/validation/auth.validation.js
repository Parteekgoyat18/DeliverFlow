import { z } from "zod";
import { BUSINESS_TYPES } from "@/lib/businessTypes";

// Note: none of these schemas accept a `role` field — the role is always
// determined by which endpoint is called (register-business -> BUSINESS_OWNER,
// register-customer -> CUSTOMER), never by client input.
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const registerBusinessSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is too short").max(120, "Business name is too long"),
  businessType: z.enum(BUSINESS_TYPES).optional().default("OTHER"),
  name: z.string().trim().min(2, "Name is too short").max(120, "Name is too long"),
  email: z.email("Enter a valid email").trim().max(254, "Email is too long"),
  password: passwordSchema,
  phone: z.string().trim().max(20, "Phone number is too long").optional(),
});

export const registerCustomerSchema = z.object({
  businessSlug: z.string().trim().min(1, "Business is required").max(120, "Business is invalid"),
  name: z.string().trim().min(2, "Name is too short").max(120, "Name is too long"),
  email: z.email("Enter a valid email").trim().max(254, "Email is too long"),
  password: passwordSchema,
  phone: z.string().trim().min(6, "A valid phone number is required").max(20, "Phone number is too long"),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email").trim().max(254, "Email is too long"),
  password: z.string().min(1, "Password is required").max(128, "Password is too long"),
  businessId: z.string().trim().max(64, "Invalid business").optional(),
});
