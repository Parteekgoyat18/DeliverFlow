import mongoose from "mongoose";
import { tenantScope } from "@/server/models/plugins/tenantScope";
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  COMPLAINT_SENTIMENT_VALUES,
  COMPLAINT_STATUS,
  COMPLAINT_STATUS_VALUES,
  AI_ANALYSIS_STATUS,
  AI_ANALYSIS_STATUS_VALUES,
} from "@/server/constants/complaint";

// Deliberately separate from `status` (the human resolution workflow) — an
// AI outage or a malformed model response must never block logging or
// resolving a complaint. Every field here is nullable except `status`
// itself, since PENDING/FAILED/UNAVAILABLE carry no classification yet.
const aiAnalysisSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: AI_ANALYSIS_STATUS_VALUES,
      default: AI_ANALYSIS_STATUS.PENDING,
    },
    category: { type: String, enum: COMPLAINT_CATEGORY_VALUES, default: null },
    priority: { type: String, enum: COMPLAINT_PRIORITY_VALUES, default: null },
    sentiment: { type: String, enum: COMPLAINT_SENTIMENT_VALUES, default: null },
    recommendedAction: { type: String, trim: true, default: null },
    error: { type: String, trim: true, default: null },
    analyzedAt: { type: Date, default: null },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    // A complaint doesn't have to reference a specific order (e.g. a
    // general service complaint), so this stays optional.
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
    // Who logged the complaint (Business Owner/Manager today — see
    // complaint.validation.js for the current role restriction).
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    status: {
      type: String,
      enum: COMPLAINT_STATUS_VALUES,
      default: COMPLAINT_STATUS.OPEN,
    },
    resolutionNotes: { type: String, trim: true, default: null },
    aiAnalysis: { type: aiAnalysisSchema, default: () => ({}) },
  },
  { timestamps: true }
);

complaintSchema.index({ businessId: 1, status: 1, createdAt: -1 });
complaintSchema.index({ businessId: 1, customerId: 1 });
complaintSchema.index({ businessId: 1, orderId: 1 });
// complaint.service.js's listComplaints filters by AI category/priority.
complaintSchema.index({ businessId: 1, "aiAnalysis.category": 1 });
complaintSchema.index({ businessId: 1, "aiAnalysis.priority": 1 });

complaintSchema.plugin(tenantScope);

export const Complaint =
  mongoose.models.Complaint || mongoose.model("Complaint", complaintSchema);
