import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { AuditLog } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import {
  AUDIT_SYSTEM_ACTOR_ROLE,
  AUDIT_ANONYMOUS_ACTOR_ROLE,
} from "@/server/constants/auditLog";
import {
  escapeRegex,
  buildPagination,
  buildDateRangeFilter,
} from "@/server/utils/queryHelpers";

/**
 * Records one audit event. Awaited (not fire-and-forget) at every call
 * site, same posture superAdminAudit.service.js's recordSuperAdminAction
 * established — a lost audit entry is the failure this feature exists to
 * prevent, so a write failure here should surface as a real error rather
 * than be silently swallowed. Pass `session` to write inside an existing
 * Mongo transaction (e.g. alongside the OrderStatusHistory insert in
 * orderStateMachine.service.js) so the audit row is atomic with the
 * mutation it documents; omit it for non-transactional writes.
 *
 * `actor` is either the authenticated User document (the common case) or a
 * plain `{ name, role }` descriptor for the two cases with no real
 * authenticated user: a webhook/system-triggered write (role: "SYSTEM"), or
 * a failed login attempt (role: "ANONYMOUS", since by definition it never
 * authenticated). `businessId` is always passed explicitly by the caller
 * (never inferred here) — some actions belong to a different business than
 * the actor's own (e.g. a Super Admin suspending a business), and some have
 * none at all.
 */
export async function recordAuditEvent({
  actor,
  action,
  entityType,
  entityId = null,
  entityLabel = null,
  businessId = null,
  previousState,
  newState,
  meta,
  metadata,
  session,
}) {
  await connectToDatabase();
  const [entry] = await AuditLog.create(
    [
      {
        businessId: businessId || null,
        actorUserId: actor?._id ?? null,
        actorName: actor?.name ?? "System",
        actorRole: actor?.role ?? AUDIT_SYSTEM_ACTOR_ROLE,
        action,
        entityType,
        entityId,
        entityLabel,
        previousState,
        newState,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        metadata,
      },
    ],
    { session }
  );
  return entry;
}

// Convenience wrapper for the one recurring "we know who almost logged in,
// but they never authenticated" case (auth.service.js's login failure
// paths) — keeps AUDIT_ANONYMOUS_ACTOR_ROLE out of every call site.
export function anonymousActor(label) {
  return { name: label, role: AUDIT_ANONYMOUS_ACTOR_ROLE };
}

function sanitizeEntry(entry) {
  return {
    id: String(entry._id),
    business:
      entry.businessId && typeof entry.businessId === "object" && entry.businessId.name
        ? { id: String(entry.businessId._id), name: entry.businessId.name }
        : null,
    actorUserId: entry.actorUserId ? String(entry.actorUserId) : null,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ? String(entry.entityId) : null,
    entityLabel: entry.entityLabel ?? null,
    previousState: entry.previousState ?? null,
    newState: entry.newState ?? null,
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent ?? null,
    metadata: entry.metadata ?? null,
    createdAt: entry.createdAt,
  };
}

function buildCommonFilter({ search, action, entityType, dateFrom, dateTo }) {
  const filter = {};
  if (action && action !== "ALL") filter.action = action;
  if (entityType && entityType !== "ALL") filter.entityType = entityType;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ actorName: pattern }, { entityLabel: pattern }];
  }
  const dateFilter = buildDateRangeFilter(dateFrom, dateTo);
  if (dateFilter) filter.createdAt = dateFilter;
  return filter;
}

/** Business Owner/Manager audit log — always scoped to the caller's own tenant. */
export async function listAuditLogs(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = { businessId: tenantId, ...buildCommonFilter(query) };
  const skip = (query.page - 1) * query.limit;
  const sort = { createdAt: query.sortOrder === "asc" ? 1 : -1 };

  const [entries, total] = await Promise.all([
    AuditLog.find(filter).sort(sort).skip(skip).limit(query.limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    entries: entries.map(sanitizeEntry),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Super Admin's platform-wide audit log — every business by default, or one
 * business when `businessId` is supplied (e.g. drilled into from that
 * business's detail page). AuditLog carries no tenantScope guard (see the
 * model's own comment), so this is a plain query, not the raw-collection
 * bypass platformAdmin.service.js's getPlatformDashboard needs for
 * tenant-scoped models.
 */
export async function listPlatformAuditLogs(query) {
  await connectToDatabase();
  const filter = buildCommonFilter(query);
  if (query.businessId && mongoose.isValidObjectId(query.businessId)) {
    filter.businessId = query.businessId;
  }
  const skip = (query.page - 1) * query.limit;
  const sort = { createdAt: query.sortOrder === "asc" ? 1 : -1 };

  const [entries, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("businessId", "name")
      .sort(sort)
      .skip(skip)
      .limit(query.limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    entries: entries.map(sanitizeEntry),
    pagination: buildPagination(query.page, query.limit, total),
  };
}
