import mongoose from "mongoose";
import {
  AUDIT_ACTION_VALUES,
  AUDIT_ENTITY_TYPE_VALUES,
  AUDIT_ACTOR_ROLE_VALUES,
} from "@/server/constants/auditLog";
import { ROLE_VALUES } from "@/server/constants/roles";

const auditLogSchema = new mongoose.Schema(
  {
    // Nullable — most entries belong to one business, but a few don't have
    // one to attach to (an anonymous failed login with no resolvable
    // account, a platform user with no business). Deliberately NOT plugged
    // into tenantScope (see note below).
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      default: null,
    },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Snapshotted at write time — an audit trail must stay readable even if
    // the actor's own account is later renamed, disabled, or removed (same
    // reasoning as SuperAdminAuditLog's actorName, which this model
    // supersedes).
    actorName: { type: String, required: true, trim: true },
    actorRole: {
      type: String,
      enum: [...ROLE_VALUES, ...AUDIT_ACTOR_ROLE_VALUES],
      required: true,
    },
    action: { type: String, enum: AUDIT_ACTION_VALUES, required: true },
    entityType: { type: String, enum: AUDIT_ENTITY_TYPE_VALUES, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    // Also snapshotted — e.g. an order number or customer name at the time
    // of the action, so the log reads clearly even after further changes.
    entityLabel: { type: String, trim: true, default: null },
    previousState: { type: mongoose.Schema.Types.Mixed },
    newState: { type: mongoose.Schema.Types.Mixed },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
    // Free-form extra context that doesn't fit previous/newState (e.g. a
    // Super Admin's suspension reason, a retry's scheduledAt).
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  // Append-only audit trail — no updatedAt, entries are never edited.
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ businessId: 1, createdAt: -1 });
auditLogSchema.index({ businessId: 1, action: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });
auditLogSchema.index({ createdAt: -1 });

// Must not be editable through normal application APIs (this feature's own
// hard requirement) — no route or service anywhere ever calls update/delete
// on this model, but this is a second, DB-level backstop: any attempted
// mutation of an existing document throws instead of silently succeeding.
// Mongoose 9 (Kareem 3.x) pre-hooks signal failure by throwing, not by
// calling next(err) — see plugins/tenantScope.js's guardQuery for the same
// pattern.
function refuseMutation() {
  throw new Error("AuditLog records are immutable and cannot be modified or deleted");
}
[
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
].forEach((op) => auditLogSchema.pre(op, refuseMutation));
auditLogSchema.pre("save", function guardSave() {
  if (!this.isNew) refuseMutation();
});

// Deliberately NOT plugged into tenantScope: businessId is legitimately
// null for some entries (an anonymous failed login, a disabled platform
// user with no business), and a Super Admin's platform-wide listing query
// has no single businessId to filter by at all — the same exception
// User.model.js and the SuperAdminAuditLog model it supersedes both carry.
// Tenant isolation for reads is enforced in auditLog.service.js instead.
export const AuditLog =
  mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);
