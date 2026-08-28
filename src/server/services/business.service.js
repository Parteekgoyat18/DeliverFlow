import { connectToDatabase } from "@/server/config/db";
import { Business } from "@/server/models";
import { ROLES } from "@/server/constants/roles";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ForbiddenError } from "@/server/errors/AppError";
import {
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_DELIVERY_SETTINGS,
  DEFAULT_ORDER_SETTINGS,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from "@/server/constants/businessSettings";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

// Fallback shape for a business document that (unreachably, in practice)
// can't be found — mirrors the schema's own defaults exactly.
const FALLBACK_DELIVERY_SETTINGS = Object.freeze({
  ...DEFAULT_DELIVERY_SETTINGS,
  customerNotificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
});

function sanitizeBusiness(business) {
  return {
    id: String(business._id),
    name: business.name,
    slug: business.slug,
    businessType: business.businessType,
    contactEmail: business.contactEmail,
    contactPhone: business.contactPhone,
    address: business.address ?? null,
    createdAt: business.createdAt,
  };
}

/**
 * `requestedBusinessId` (from a URL param, e.g. GET /businesses/:id) is
 * NEVER trusted on its own — a non-SUPER_ADMIN user may only ever resolve
 * to their own tenant. A mismatch returns 404 (not 403) so cross-tenant
 * requests can't even confirm another business exists.
 */
export async function getBusinessForUser(user, requestedBusinessId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);

  const targetId = requestedBusinessId ?? tenantId;
  if (!targetId) {
    throw new NotFoundError("Business not found");
  }

  if (user.role !== ROLES.SUPER_ADMIN && String(targetId) !== String(tenantId)) {
    throw new NotFoundError("Business not found");
  }

  const business = await Business.findById(targetId);
  if (!business) {
    throw new NotFoundError("Business not found");
  }

  return sanitizeBusiness(business);
}

// ---------------------------------------------------------------------------
// Business Settings — profile, delivery settings, order settings, and staff
// permissions. GET is available to Business Owner + Manager (Managers need
// to see, e.g., the configured minimum order amount or their own granted
// capabilities); every PATCH below is Owner-only, enforced by the routes'
// `withRole(ROLES.BUSINESS_OWNER)` gate — Managers can never modify
// Owner-level settings, only the tenant-scoped lookup happens here.
// ---------------------------------------------------------------------------

function sanitizeSettingsAddress(address) {
  if (!address) return null;
  return {
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    state: address.state ?? null,
    postalCode: address.postalCode ?? null,
    latitude: address.geo?.coordinates?.[1] ?? null,
    longitude: address.geo?.coordinates?.[0] ?? null,
  };
}

function toSettingsAddressDoc(address) {
  if (!address) return undefined;
  return {
    line1: address.line1,
    line2: address.line2 || undefined,
    city: address.city,
    state: address.state || undefined,
    postalCode: address.postalCode || undefined,
    geo:
      address.latitude != null && address.longitude != null
        ? { type: "Point", coordinates: [address.longitude, address.latitude] }
        : undefined,
  };
}

function sanitizeProfile(business) {
  return {
    id: String(business._id),
    name: business.name,
    slug: business.slug,
    businessType: business.businessType,
    logoUrl: business.logoUrl ?? null,
    website: business.website ?? null,
    phone: business.contactPhone ?? null,
    email: business.contactEmail ?? null,
    address: sanitizeSettingsAddress(business.address),
    createdAt: business.createdAt,
  };
}

function sanitizeDeliverySettings(deliverySettings) {
  return {
    deliveryFee: deliverySettings.deliveryFee,
    maxDeliveryDistanceKm: deliverySettings.maxDeliveryDistanceKm ?? null,
    codEnabled: deliverySettings.codEnabled,
    onlinePaymentEnabled: deliverySettings.onlinePaymentEnabled,
    otpRequired: deliverySettings.otpRequired,
    photoRequired: deliverySettings.photoRequired,
    signatureRequired: deliverySettings.signatureRequired,
    customerNotificationPreferences: {
      orderCreated: deliverySettings.customerNotificationPreferences.orderCreated,
      orderAssigned: deliverySettings.customerNotificationPreferences.orderAssigned,
      deliveryStarted: deliverySettings.customerNotificationPreferences.deliveryStarted,
      deliveryArrived: deliverySettings.customerNotificationPreferences.deliveryArrived,
      deliveryCompleted:
        deliverySettings.customerNotificationPreferences.deliveryCompleted,
      deliveryAttemptFailed:
        deliverySettings.customerNotificationPreferences.deliveryAttemptFailed,
      paymentReceived: deliverySettings.customerNotificationPreferences.paymentReceived,
      paymentFailed: deliverySettings.customerNotificationPreferences.paymentFailed,
    },
  };
}

function sanitizeOrderSettings(orderSettings) {
  return {
    orderNumberPrefix: orderSettings.orderNumberPrefix,
    orderNumberPadding: orderSettings.orderNumberPadding,
    minOrderAmount: orderSettings.minOrderAmount,
    cancellationWindowMinutes: orderSettings.cancellationWindowMinutes ?? null,
    disallowCancellationAfterDispatch: orderSettings.disallowCancellationAfterDispatch,
    maxRetryAttempts: orderSettings.maxRetryAttempts ?? null,
  };
}

function sanitizeStaffPermissions(staffPermissions) {
  return {
    manageOrders: staffPermissions.manageOrders,
    manageCustomers: staffPermissions.manageCustomers,
    manageDeliveryStaff: staffPermissions.manageDeliveryStaff,
    assignDeliveries: staffPermissions.assignDeliveries,
    manageComplaints: staffPermissions.manageComplaints,
    managePayments: staffPermissions.managePayments,
    viewAnalytics: staffPermissions.viewAnalytics,
    viewAuditLog: staffPermissions.viewAuditLog,
  };
}

/**
 * Every Business Settings operation resolves the caller's own business this
 * way — never a client-supplied id — so cross-tenant access is impossible
 * by construction, not just by convention.
 */
async function findOwnBusiness(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const business = tenantId ? await Business.findById(tenantId) : null;
  if (!business) {
    throw new NotFoundError("Business not found");
  }
  return business;
}

export async function getBusinessSettings(user) {
  const business = await findOwnBusiness(user);
  return {
    profile: sanitizeProfile(business),
    deliverySettings: sanitizeDeliverySettings(business.deliverySettings),
    orderSettings: sanitizeOrderSettings(business.orderSettings),
    staffPermissions: sanitizeStaffPermissions(business.staffPermissions),
  };
}

// One shared writer for all four Business Settings sections — every PATCH
// here logs the same way: previous vs. new sanitized snapshot of just the
// section that changed, tagged with which section in `metadata` so the
// audit log's action filter (BUSINESS_SETTINGS_CHANGED) can still be told
// apart by entity in the UI without four separate actions.
async function logSettingsChange(user, tenantId, business, section, previousState, meta) {
  const sanitizers = {
    profile: sanitizeProfile,
    deliverySettings: sanitizeDeliverySettings,
    orderSettings: sanitizeOrderSettings,
    staffPermissions: sanitizeStaffPermissions,
  };
  const sanitize = sanitizers[section];
  const newState = sanitize(section === "profile" ? business : business[section]);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.BUSINESS_SETTINGS_CHANGED,
    entityType: AUDIT_ENTITY_TYPE.BUSINESS_SETTINGS,
    entityId: business._id,
    entityLabel: business.name,
    businessId: tenantId,
    previousState,
    newState,
    metadata: { section },
    meta,
  });
}

export async function updateBusinessProfile(user, input, meta) {
  const business = await findOwnBusiness(user);
  const previousState = sanitizeProfile(business);

  if (input.name !== undefined) business.name = input.name;
  if (input.businessType !== undefined) business.businessType = input.businessType;
  if (input.logoUrl !== undefined) business.logoUrl = input.logoUrl;
  if (input.website !== undefined) business.website = input.website;
  if (input.phone !== undefined) business.contactPhone = input.phone;
  if (input.email !== undefined) business.contactEmail = input.email;
  if (input.address !== undefined) {
    business.address =
      input.address === null ? undefined : toSettingsAddressDoc(input.address);
  }

  await business.save();
  await logSettingsChange(
    user,
    getTenantId(user),
    business,
    "profile",
    previousState,
    meta
  );
  return sanitizeProfile(business);
}

export async function updateDeliverySettings(user, input, meta) {
  const business = await findOwnBusiness(user);
  const previousState = sanitizeDeliverySettings(business.deliverySettings);
  const settings = business.deliverySettings;

  if (input.deliveryFee !== undefined) settings.deliveryFee = input.deliveryFee;
  if (input.maxDeliveryDistanceKm !== undefined) {
    settings.maxDeliveryDistanceKm = input.maxDeliveryDistanceKm;
  }
  if (input.codEnabled !== undefined) settings.codEnabled = input.codEnabled;
  if (input.onlinePaymentEnabled !== undefined) {
    settings.onlinePaymentEnabled = input.onlinePaymentEnabled;
  }
  if (input.otpRequired !== undefined) settings.otpRequired = input.otpRequired;
  if (input.photoRequired !== undefined) settings.photoRequired = input.photoRequired;
  if (input.signatureRequired !== undefined) {
    settings.signatureRequired = input.signatureRequired;
  }
  if (input.customerNotificationPreferences !== undefined) {
    Object.entries(input.customerNotificationPreferences).forEach(([key, value]) => {
      if (value !== undefined) settings.customerNotificationPreferences[key] = value;
    });
  }

  await business.save();
  await logSettingsChange(
    user,
    getTenantId(user),
    business,
    "deliverySettings",
    previousState,
    meta
  );
  return sanitizeDeliverySettings(business.deliverySettings);
}

export async function updateOrderSettings(user, input, meta) {
  const business = await findOwnBusiness(user);
  const previousState = sanitizeOrderSettings(business.orderSettings);
  const settings = business.orderSettings;

  if (input.orderNumberPrefix !== undefined) {
    settings.orderNumberPrefix = input.orderNumberPrefix;
  }
  if (input.orderNumberPadding !== undefined) {
    settings.orderNumberPadding = input.orderNumberPadding;
  }
  if (input.minOrderAmount !== undefined) settings.minOrderAmount = input.minOrderAmount;
  if (input.cancellationWindowMinutes !== undefined) {
    settings.cancellationWindowMinutes = input.cancellationWindowMinutes;
  }
  if (input.disallowCancellationAfterDispatch !== undefined) {
    settings.disallowCancellationAfterDispatch = input.disallowCancellationAfterDispatch;
  }
  if (input.maxRetryAttempts !== undefined) {
    settings.maxRetryAttempts = input.maxRetryAttempts;
  }

  await business.save();
  await logSettingsChange(
    user,
    getTenantId(user),
    business,
    "orderSettings",
    previousState,
    meta
  );
  return sanitizeOrderSettings(business.orderSettings);
}

export async function updateStaffPermissions(user, input, meta) {
  const business = await findOwnBusiness(user);
  const previousState = sanitizeStaffPermissions(business.staffPermissions);
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined) business.staffPermissions[key] = value;
  });
  await business.save();
  await logSettingsChange(
    user,
    getTenantId(user),
    business,
    "staffPermissions",
    previousState,
    meta
  );
  return sanitizeStaffPermissions(business.staffPermissions);
}

/**
 * The enforcement side of Staff Permissions (server/middleware/
 * withPermission.js) — Business Owner and Super Admin always pass without
 * even reading the business document; only a Manager's request pays the
 * lookup cost. Missing/legacy documents fall back to
 * DEFAULT_STAFF_PERMISSIONS (permissive), matching the schema's own
 * defaults so a business created before this feature existed behaves
 * exactly as it did before.
 */
export async function assertStaffPermission(user, permissionKey) {
  if (user.role !== ROLES.BUSINESS_MANAGER) return;

  await connectToDatabase();
  const tenantId = getTenantId(user);
  const business = await Business.findById(tenantId).select("staffPermissions");
  const allowed =
    business?.staffPermissions?.[permissionKey] ??
    DEFAULT_STAFF_PERMISSIONS[permissionKey] ??
    false;

  if (!allowed) {
    throw new ForbiddenError("Your Business Owner has not granted you this permission");
  }
}

/**
 * Internal, unsanitized settings lookup for other services to enforce
 * against (order creation, cancellation rules, retry limits, proof
 * requirements, notification preferences) — never returned directly over
 * the API. Missing documents (should be unreachable once a tenantId exists,
 * but defensive since callers pass a raw tenantId, not a verified user)
 * fall back to the same defaults the schema itself uses.
 */
export async function getBusinessConfig(tenantId) {
  await connectToDatabase();
  const business = await Business.findById(tenantId).select(
    "deliverySettings orderSettings address"
  );
  return {
    deliverySettings: business?.deliverySettings ?? FALLBACK_DELIVERY_SETTINGS,
    orderSettings: business?.orderSettings ?? DEFAULT_ORDER_SETTINGS,
    address: business?.address ?? null,
  };
}
