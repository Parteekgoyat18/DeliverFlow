import { z } from "zod";
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  COMPLAINT_SENTIMENT_VALUES,
  COMPLAINT_STATUS_VALUES,
} from "@/server/constants/complaint";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const createComplaintSchema = z.object({
  customerId: z.string().trim().min(1, "Customer is required"),
  orderId: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  description: z
    .string()
    .trim()
    .min(10, "Describe the complaint in at least 10 characters")
    .max(4000),
});

export const listComplaintsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum([...COMPLAINT_STATUS_VALUES, "ALL"]).default("ALL"),
  category: z.enum([...COMPLAINT_CATEGORY_VALUES, "ALL"]).default("ALL"),
  priority: z.enum([...COMPLAINT_PRIORITY_VALUES, "ALL"]).default("ALL"),
});

export const setComplaintStatusSchema = z.object({
  status: z.enum(COMPLAINT_STATUS_VALUES),
  resolutionNotes: z.preprocess(emptyToUndefined, z.string().trim().max(2000).optional()),
});

/**
 * The contract the AI's response must satisfy before it's ever written to
 * `Complaint.aiAnalysis` — enforced server-side in complaintClassifier.service.js
 * regardless of what the model's `output_config.format` already constrained
 * at the API layer, so a malformed or unexpected response degrades to
 * `FAILED` instead of being trusted blind.
 */
export const aiComplaintAnalysisSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORY_VALUES),
  priority: z.enum(COMPLAINT_PRIORITY_VALUES),
  sentiment: z.enum(COMPLAINT_SENTIMENT_VALUES),
  recommendedAction: z.string().trim().min(1).max(500),
});
