import { z } from "zod";
import { ANALYTICS_RANGE, ANALYTICS_RANGE_VALUES } from "@/server/constants/analyticsRange";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

// Bounds how many local days a CUSTOM range can zero-fill (orders/revenue by
// day) and how many documents a single request can scan — a business owner
// picking a multi-year range shouldn't be able to force an unbounded scan.
const MAX_CUSTOM_RANGE_DAYS = 366;

export const analyticsQuerySchema = z
  .object({
    range: z.enum(ANALYTICS_RANGE_VALUES).default(ANALYTICS_RANGE.LAST_7_DAYS),
    dateFrom: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    dateTo: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  })
  .superRefine((data, ctx) => {
    if (data.range !== ANALYTICS_RANGE.CUSTOM) return;

    if (!data.dateFrom || !data.dateTo) {
      ctx.addIssue({
        code: "custom",
        path: ["dateFrom"],
        message: "dateFrom and dateTo are required for a custom range",
      });
      return;
    }

    if (data.dateFrom > data.dateTo) {
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "dateFrom must be before dateTo",
      });
      return;
    }

    const spanDays = (data.dateTo - data.dateFrom) / (24 * 60 * 60 * 1000);
    if (spanDays > MAX_CUSTOM_RANGE_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: `Custom range cannot exceed ${MAX_CUSTOM_RANGE_DAYS} days`,
      });
    }
  });
