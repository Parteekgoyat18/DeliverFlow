import mongoose from "mongoose";
import { ROLES, ROLE_VALUES } from "@/server/constants/roles";

const userSchema = new mongoose.Schema(
  {
    // Required for every role except SUPER_ADMIN, who exists outside any
    // tenant. A custom validator (not `required: true`) is used so the
    // constraint matches that exception exactly.
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      validate: {
        validator: function (value) {
          return this.role === ROLES.SUPER_ADMIN ? true : Boolean(value);
        },
        message: "businessId is required for every role except SUPER_ADMIN",
      },
    },
    role: { type: String, enum: ROLE_VALUES, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    // select: false — never returned by default queries; auth code must
    // opt in explicitly with .select("+passwordHash").
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    // Bumped to invalidate every outstanding refresh token for this user
    // (PROGRESS.md architecture decision #6). Also bumped on every
    // successful token refresh (auth.service.js's refreshSession) so a
    // refresh token can only ever be used once — a captured-and-replayed
    // token stops working the moment the legitimate client refreshes.
    refreshTokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    // Login-attempt throttling (server/constants/auth.js), reset to 0/null
    // on any successful login.
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

// Email is unique per business (tenant users)...
userSchema.index(
  { businessId: 1, email: 1 },
  { unique: true, partialFilterExpression: { businessId: { $exists: true } } }
);
// ...and globally unique among Super Admins, who carry no businessId.
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { role: ROLES.SUPER_ADMIN } }
);
userSchema.index({ businessId: 1, role: 1 });

// Deliberately NOT plugged into tenantScope: Super Admin queries have no
// businessId to filter on by design. Tenant isolation for User reads is
// the auth/service layer's job (Phase 1), not this model's.

export const User = mongoose.models.User || mongoose.model("User", userSchema);
