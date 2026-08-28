import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Business, User, Order, Delivery, Payment, ErrorLog } from "@/server/models";
import { ROLES } from "@/server/constants/roles";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import { NotFoundError, ForbiddenError } from "@/server/errors/AppError";
import {
  BUSINESS_ACCOUNT_STATUS,
  PLATFORM_USER_STATUS,
} from "@/server/constants/superAdmin";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

const DB_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeBusinessSummary(business) {
  return {
    id: String(business._id),
    name: business.name,
    slug: business.slug,
    businessType: business.businessType,
    contactEmail: business.contactEmail ?? null,
    contactPhone: business.contactPhone ?? null,
    status: business.isActive
      ? BUSINESS_ACCOUNT_STATUS.ACTIVE
      : BUSINESS_ACCOUNT_STATUS.SUSPENDED,
    createdAt: business.createdAt,
  };
}

function sanitizeBusinessDetail(business) {
  return {
    ...sanitizeBusinessSummary(business),
    logoUrl: business.logoUrl ?? null,
    website: business.website ?? null,
    address: business.address
      ? {
          line1: business.address.line1,
          line2: business.address.line2 ?? null,
          city: business.address.city,
          state: business.address.state ?? null,
          postalCode: business.address.postalCode ?? null,
        }
      : null,
    updatedAt: business.updatedAt,
  };
}

function sanitizePlatformUser(user) {
  const business =
    user.businessId && typeof user.businessId === "object" && user.businessId.name
      ? {
          id: String(user.businessId._id),
          name: user.businessId.name,
          slug: user.businessId.slug,
        }
      : null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    status: user.isActive ? PLATFORM_USER_STATUS.ACTIVE : PLATFORM_USER_STATUS.DISABLED,
    business,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

/**
 * Loads a business with no tenant/ownership check — every caller here is
 * already gated to SUPER_ADMIN by the route (withRole), whose whole job is
 * cross-tenant visibility, unlike getTenantId-scoped lookups everywhere
 * else in this app.
 */
async function findBusinessOrThrow(businessId) {
  if (!mongoose.isValidObjectId(businessId)) {
    throw new NotFoundError("Business not found");
  }
  const business = await Business.findById(businessId);
  if (!business) {
    throw new NotFoundError("Business not found");
  }
  return business;
}

async function findPlatformUserOrThrow(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new NotFoundError("User not found");
  }
  const user = await User.findById(userId).populate("businessId", "name slug");
  if (!user) {
    throw new NotFoundError("User not found");
  }
  return user;
}

/**
 * Platform-wide totals span every tenant by design. Order/Delivery/Payment
 * carry the tenantScope plugin (server/models/plugins/tenantScope.js),
 * which refuses any query without a businessId filter — a safety net for
 * per-tenant service code (architecture decision #7's "layer 3 backstop").
 * A legitimate cross-tenant platform read must deliberately bypass that:
 * `Model.collection` is the raw MongoDB driver Collection Mongoose wraps
 * internally, so calling it directly skips Mongoose's query middleware (and
 * therefore the guard) entirely. Used ONLY here — nowhere in tenant-scoped
 * service code reaches for this.
 */
export async function getPlatformDashboard() {
  await connectToDatabase();

  const [
    totalBusinesses,
    activeBusinesses,
    totalUsers,
    totalOrders,
    totalDeliveries,
    revenueRows,
  ] = await Promise.all([
    Business.countDocuments({}),
    Business.countDocuments({ isActive: true }),
    User.countDocuments({}),
    Order.collection.countDocuments({}),
    Delivery.collection.countDocuments({}),
    Payment.collection
      .aggregate([
        { $match: { status: PAYMENT_STATUS.PAID } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
  ]);

  return {
    totalBusinesses,
    activeBusinesses,
    suspendedBusinesses: totalBusinesses - activeBusinesses,
    totalUsers,
    totalOrders,
    totalDeliveries,
    platformRevenue: revenueRows[0]?.total ?? 0,
  };
}

function buildBusinessFilter({ search, status }) {
  const filter = {};
  if (status && status !== "ALL") {
    filter.isActive = status === BUSINESS_ACCOUNT_STATUS.ACTIVE;
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { slug: pattern }, { contactEmail: pattern }];
  }
  return filter;
}

export async function listBusinessesForAdmin(query) {
  await connectToDatabase();
  const filter = buildBusinessFilter(query);
  const skip = (query.page - 1) * query.limit;

  const [businesses, total] = await Promise.all([
    Business.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    Business.countDocuments(filter),
  ]);

  return {
    businesses: businesses.map(sanitizeBusinessSummary),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Read-only business profile plus real operational statistics — never a
 * path to editing business data itself (name, settings, etc. have no
 * Super Admin-facing write path anywhere in this feature; only
 * setBusinessActiveStatus, below, ever mutates a Business document, and it
 * only ever touches `isActive`). Every stat query here supplies the known
 * businessId, so it passes the tenantScope guard the normal way — unlike
 * getPlatformDashboard's cross-tenant totals, no bypass is needed.
 */
export async function getBusinessDetailForAdmin(businessId) {
  await connectToDatabase();
  const business = await findBusinessOrThrow(businessId);
  const tenantFilter = { businessId: business._id };

  const [
    ownerCount,
    managerCount,
    executiveCount,
    customerCount,
    totalOrders,
    deliveredOrders,
    revenueRows,
  ] = await Promise.all([
    User.countDocuments({ businessId: business._id, role: ROLES.BUSINESS_OWNER }),
    User.countDocuments({ businessId: business._id, role: ROLES.BUSINESS_MANAGER }),
    User.countDocuments({ businessId: business._id, role: ROLES.DELIVERY_EXECUTIVE }),
    User.countDocuments({ businessId: business._id, role: ROLES.CUSTOMER }),
    Order.countDocuments(tenantFilter),
    Order.countDocuments({ ...tenantFilter, status: ORDER_STATUS.DELIVERED }),
    Payment.aggregate([
      { $match: { businessId: business._id, status: PAYMENT_STATUS.PAID } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    business: sanitizeBusinessDetail(business),
    stats: {
      ownerCount,
      managerCount,
      executiveCount,
      customerCount,
      totalUsers: ownerCount + managerCount + executiveCount + customerCount,
      totalOrders,
      deliveredOrders,
      totalRevenue: revenueRows[0]?.total ?? 0,
    },
  };
}

/**
 * The only Super Admin write path onto a Business document, and it only
 * ever touches `isActive` — this is what makes "do not allow Super Admin
 * actions to accidentally modify business operational data" true by
 * construction rather than by convention. A suspended business's users are
 * cut off immediately on their very next request (authenticate.js) and at
 * login (auth.service.js), same "flip a flag, real enforcement reads it
 * everywhere" posture as Business Settings / Delivery Staff status.
 */
export async function setBusinessActiveStatus(actor, businessId, status, reason, meta) {
  await connectToDatabase();
  const business = await findBusinessOrThrow(businessId);
  const wasActive = business.isActive;
  const isActive = status === BUSINESS_ACCOUNT_STATUS.ACTIVE;

  business.isActive = isActive;
  await business.save();

  // businessId is the affected business itself (not the actor's — a Super
  // Admin has none) so that business's own tenant audit log also shows this
  // action, not just the platform-wide one.
  await recordAuditEvent({
    actor,
    action: isActive ? AUDIT_ACTION.BUSINESS_ACTIVATED : AUDIT_ACTION.BUSINESS_SUSPENDED,
    entityType: AUDIT_ENTITY_TYPE.BUSINESS,
    entityId: business._id,
    entityLabel: business.name,
    businessId: business._id,
    previousState: { isActive: wasActive },
    newState: { isActive },
    metadata: reason ? { reason } : undefined,
    meta,
  });

  return sanitizeBusinessDetail(business);
}

function buildPlatformUserFilter({ search, role, status }) {
  const filter = {};
  if (role && role !== "ALL") filter.role = role;
  if (status && status !== "ALL") {
    filter.isActive = status === PLATFORM_USER_STATUS.ACTIVE;
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }
  return filter;
}

export async function listPlatformUsers(query) {
  await connectToDatabase();
  const filter = buildPlatformUserFilter(query);
  const skip = (query.page - 1) * query.limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate("businessId", "name slug")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(sanitizePlatformUser),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getPlatformUserDetail(userId) {
  await connectToDatabase();
  const user = await findPlatformUserOrThrow(userId);
  return sanitizePlatformUser(user);
}

/**
 * Disables/re-enables any non-Super-Admin platform user. Two guards prevent
 * this from ever being used to lock out platform administration itself:
 * a Super Admin can't be targeted at all (they aren't scoped to this
 * feature's "abusive account" concern), and an actor can't target their own
 * account. Disabling immediately invalidates the account the same way
 * deliveryStaff.service.js's setDeliveryExecutiveStatus does — isActive is
 * already re-checked on every request (authenticate.js), and bumping
 * refreshTokenVersion closes the refresh-token window too.
 */
export async function setPlatformUserStatus(actor, userId, status, reason, meta) {
  await connectToDatabase();
  if (!mongoose.isValidObjectId(userId)) {
    throw new NotFoundError("User not found");
  }
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  if (user.role === ROLES.SUPER_ADMIN) {
    throw new ForbiddenError("Super Admin accounts cannot be managed from here");
  }
  if (String(user._id) === String(actor._id)) {
    throw new ForbiddenError("You cannot change the status of your own account");
  }

  const wasActive = user.isActive;
  const isActive = status === PLATFORM_USER_STATUS.ACTIVE;
  user.isActive = isActive;
  if (!isActive) {
    user.refreshTokenVersion += 1;
  }
  await user.save();

  // businessId is the target user's own business (if any), so that
  // business's tenant audit log also shows one of its accounts being
  // enabled/disabled by the platform, not just the platform-wide log.
  await recordAuditEvent({
    actor,
    action: isActive ? AUDIT_ACTION.USER_ENABLED : AUDIT_ACTION.USER_DISABLED,
    entityType: AUDIT_ENTITY_TYPE.USER,
    entityId: user._id,
    entityLabel: `${user.name} <${user.email}>`,
    businessId: user.businessId ?? null,
    previousState: { isActive: wasActive },
    newState: { isActive },
    metadata: reason ? { reason } : undefined,
    meta,
  });

  await user.populate("businessId", "name slug");
  return sanitizePlatformUser(user);
}

/**
 * API/DB status, basic non-sensitive system stats, and the most recent
 * unexpected server errors (handleApiError persists these — see
 * ErrorLog.model.js). Deliberately excludes raw stack traces and any env
 * var/credential — nothing here should leak infrastructure secrets.
 */
export async function getPlatformHealth() {
  await connectToDatabase();
  const dbState = mongoose.connection.readyState;

  const recentErrors = await ErrorLog.find({})
    .sort({ createdAt: -1 })
    .limit(20)
    .select("-stack");

  return {
    api: { status: "ok" },
    database: { status: DB_STATE_LABELS[dbState] ?? "unknown" },
    system: {
      uptimeSeconds: Math.round(process.uptime()),
      nodeEnv: process.env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
    recentErrors: recentErrors.map((entry) => ({
      id: String(entry._id),
      message: entry.message,
      method: entry.method ?? null,
      path: entry.path ?? null,
      statusCode: entry.statusCode ?? null,
      occurredAt: entry.createdAt,
    })),
  };
}
