import mongoose from "mongoose";

// Backs Platform Health's "Recent errors" (Super Admin platform). Populated
// only for genuinely unexpected failures (handleApiError's INTERNAL_ERROR
// branch) — routine 4xx AppErrors (validation, not-found, forbidden, etc.)
// are normal operation, not logged here. Bounded by a TTL index rather than
// kept forever, unlike SuperAdminAuditLog — this is an operational log, not
// a compliance trail.
const errorLogSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true },
    stack: { type: String },
    method: { type: String },
    path: { type: String },
    statusCode: { type: Number },
  },
  { timestamps: true }
);

errorLogSchema.index({ createdAt: -1 });
// 30-day retention.
errorLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

// Platform-level, not tenant-owned — no businessId field, no tenantScope
// plugin (mirrors User.model.js's Super Admin exception).
export const ErrorLog =
  mongoose.models.ErrorLog || mongoose.model("ErrorLog", errorLogSchema);
