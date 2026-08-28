import { z } from "zod";
import { NOTIFICATION_TYPE_VALUES } from "@/server/constants/notification";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  // z.coerce.boolean() would treat the string "false" as truthy (Boolean("false")
  // === true) — an explicit enum + transform avoids that footgun.
  unreadOnly: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  type: z.enum([...NOTIFICATION_TYPE_VALUES, "ALL"]).default("ALL"),
  dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
