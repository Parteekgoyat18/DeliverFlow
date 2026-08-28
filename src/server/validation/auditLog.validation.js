import { z } from "zod";
import {
  AUDIT_ACTION_VALUES,
  AUDIT_ENTITY_TYPE_VALUES,
} from "@/server/constants/auditLog";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

// `search` matches against the snapshotted actor name — the "filter by
// user" requirement, without needing a user-picker component the rest of
// this codebase doesn't have anywhere else either.
const baseAuditLogQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  action: z.enum([...AUDIT_ACTION_VALUES, "ALL"]).default("ALL"),
  entityType: z.enum([...AUDIT_ENTITY_TYPE_VALUES, "ALL"]).default("ALL"),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
};

export const listAuditLogsQuerySchema = z.object(baseAuditLogQuery);

// Super Admin's platform-wide view additionally accepts an optional
// businessId to drill into one tenant's log (e.g. linked from that
// business's detail page) — omitted means every business.
export const listPlatformAuditLogsQuerySchema = z.object({
  ...baseAuditLogQuery,
  businessId: z.preprocess(emptyToUndefined, z.string().trim().optional()),
});
