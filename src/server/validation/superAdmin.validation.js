import { z } from "zod";
import { ROLE_VALUES } from "@/server/constants/roles";
import {
  BUSINESS_ACCOUNT_STATUS_VALUES,
  PLATFORM_USER_STATUS_VALUES,
} from "@/server/constants/superAdmin";

const reasonSchema = z.string().trim().max(500).optional();

export const listBusinessesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.enum([...BUSINESS_ACCOUNT_STATUS_VALUES, "ALL"]).default("ALL"),
});

// A reason is required for the "negative" transition (suspend/disable) —
// audit logging is only meaningful if it captures why — but optional when
// restoring access, where the "why" is usually just "this was resolved".
export const setBusinessStatusSchema = z
  .object({
    status: z.enum(BUSINESS_ACCOUNT_STATUS_VALUES),
    reason: reasonSchema,
  })
  .superRefine((value, ctx) => {
    if (value.status === "SUSPENDED" && !value.reason?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "A reason is required when suspending a business",
      });
    }
  });

export const listPlatformUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  role: z.enum([...ROLE_VALUES, "ALL"]).default("ALL"),
  status: z.enum([...PLATFORM_USER_STATUS_VALUES, "ALL"]).default("ALL"),
});

export const setPlatformUserStatusSchema = z
  .object({
    status: z.enum(PLATFORM_USER_STATUS_VALUES),
    reason: reasonSchema,
  })
  .superRefine((value, ctx) => {
    if (value.status === "DISABLED" && !value.reason?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "A reason is required when disabling an account",
      });
    }
  });

// Platform-wide audit log query schema now lives in
// validation/auditLog.validation.js (listPlatformAuditLogsQuerySchema),
// alongside every other audited action's shared vocabulary.
