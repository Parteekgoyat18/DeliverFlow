import mongoose from "mongoose";
import { connectToDatabase, withOptionalTransaction } from "@/server/config/db";
import { DeliveryStaff, User, Order } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { hashPassword } from "@/server/utils/password";
import { NotFoundError, ConflictError } from "@/server/errors/AppError";
import { ROLES } from "@/server/constants/roles";
import { DELIVERY_STAFF_STATUS } from "@/server/constants/deliveryStaffStatus";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";
import {
  escapeRegex,
  buildPagination,
  buildDateRangeFilter,
  buildSortOption,
} from "@/server/utils/queryHelpers";

// Client-input sortBy is validated by a zod enum first (listDeliveryStaffQuerySchema)
// and re-checked against this allowlist as a second guard — "completionRate"/
// "totalDeliveries" only exist as computed fields inside listDeliveryExecutives'
// own aggregation pipeline below, not on the DeliveryStaff schema itself.
const DELIVERY_STAFF_SORT_FIELDS = {
  createdAt: "createdAt",
  joinedAt: "joinedAt",
  employeeCode: "employeeCode",
  completionRate: "completionRate",
  totalDeliveries: "totalDeliveries",
};
const DELIVERY_STAFF_DEFAULT_SORT = { createdAt: -1 };

// Orders with the delivery executive actively in possession of the order —
// mirrors dashboard.service.js's ACTIVE_DELIVERY_STATUSES definition.
const ACTIVE_ORDER_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
];

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

function sanitizeDeliveryStaff(staff) {
  const user = staff.userId;
  return {
    id: String(staff._id),
    userId: String(user._id),
    employeeCode: staff.employeeCode,
    name: user.name,
    phone: user.phone ?? null,
    email: user.email,
    profilePhotoUrl: staff.profilePhotoUrl ?? null,
    status: staff.status,
    availability: staff.availability,
    joinedAt: staff.joinedAt,
    businessId: String(staff.businessId),
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

/**
 * Loads a delivery staff profile scoped to the caller's tenant — a bad id
 * or a real id belonging to another business both resolve to 404 (mirrors
 * findTenantCustomer in customer.service.js).
 */
async function findTenantDeliveryStaff(tenantId, id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new NotFoundError("Delivery executive not found");
  }
  const staff = await DeliveryStaff.findOne({ _id: id, businessId: tenantId }).populate(
    "userId"
  );
  if (!staff || !staff.userId) {
    throw new NotFoundError("Delivery executive not found");
  }
  return staff;
}

/**
 * Resolves which User ids (delivery executives of this tenant) match a
 * free-text search, so the staff-list query can search across the linked
 * User's name/phone/email alongside DeliveryStaff.employeeCode.
 */
async function resolveSearchMatch(tenantId, search) {
  const pattern = new RegExp(escapeRegex(search), "i");
  const users = await User.find({
    businessId: tenantId,
    role: ROLES.DELIVERY_EXECUTIVE,
    $or: [{ name: pattern }, { phone: pattern }, { email: pattern }],
  }).select("_id");
  return { userIds: users.map((u) => u._id), pattern };
}

export async function createDeliveryExecutive(user, input, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const passwordHash = await hashPassword(input.password);

  const { staff } = await withOptionalTransaction(async (session) => {
    let createdUser;
    try {
      [createdUser] = await User.create(
        [
          {
            businessId: tenantId,
            role: ROLES.DELIVERY_EXECUTIVE,
            name: input.name,
            email: input.email,
            passwordHash,
            phone: input.phone,
          },
        ],
        { session }
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("A staff account with this email already exists");
      }
      throw error;
    }

    let createdStaff;
    try {
      [createdStaff] = await DeliveryStaff.create(
        [
          {
            businessId: tenantId,
            userId: createdUser._id,
            employeeCode: input.employeeCode,
            profilePhotoUrl: input.profilePhotoUrl,
            joinedAt: input.joinedAt ?? new Date(),
          },
        ],
        { session }
      );
    } catch (error) {
      // No transaction available (standalone Mongo) — clean up manually so
      // a failed create doesn't leave an orphaned login-capable User behind.
      if (!session) {
        await User.deleteOne({ _id: createdUser._id });
      }
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("An employee with this ID already exists");
      }
      throw error;
    }

    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.USER_CREATED,
      entityType: AUDIT_ENTITY_TYPE.USER,
      entityId: createdUser._id,
      entityLabel: createdUser.email,
      businessId: tenantId,
      newState: {
        name: createdUser.name,
        email: createdUser.email,
        role: createdUser.role,
      },
      meta,
      session,
    });
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.DELIVERY_STAFF_CREATED,
      entityType: AUDIT_ENTITY_TYPE.DELIVERY_STAFF,
      entityId: createdStaff._id,
      entityLabel: createdStaff.employeeCode,
      businessId: tenantId,
      newState: { employeeCode: createdStaff.employeeCode, name: createdUser.name },
      meta,
      session,
    });

    createdStaff.userId = createdUser;
    return { staff: createdStaff };
  });

  return sanitizeDeliveryStaff(staff);
}

function sanitizeAggregatedDeliveryStaff(staff) {
  const user = staff.user;
  return {
    id: String(staff._id),
    userId: String(user._id),
    employeeCode: staff.employeeCode,
    name: user.name,
    phone: user.phone ?? null,
    email: user.email,
    profilePhotoUrl: staff.profilePhotoUrl ?? null,
    status: staff.status,
    availability: staff.availability,
    joinedAt: staff.joinedAt,
    businessId: String(staff.businessId),
    totalDeliveries: staff.totalDeliveries,
    completedDeliveries: staff.completedDeliveries,
    activeDeliveries: staff.activeDeliveries,
    // Percent, 1 decimal — same shape as getDeliveryExecutivePerformanceMetrics's
    // completionRatePercent below, so both endpoints agree on units.
    completionRatePercent: Math.round((staff.completionRate ?? 0) * 1000) / 10,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

/**
 * Listing is a single aggregation (not a plain find+populate) so "sort by
 * delivery performance" can exist at all — completedDeliveries/totalDeliveries
 * are computed per staff member, not stored fields. Joins against Order via
 * its denormalized deliveryStaffId (same field
 * getDeliveryExecutivePerformanceMetrics already uses for a single staff
 * member, below), not Delivery.assignedStaffId, to stay consistent with that
 * existing convention. Using one pipeline for every sort (not just
 * "performance") also fixes a pre-existing bug: the old find+populate path's
 * `total` count could include staff whose linked User no longer resolves,
 * since orphans were only filtered out *after* counting — the `$unwind` here
 * (non-preserving) drops them before the `$facet`'s own count.
 */
export async function listDeliveryExecutives(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  // Unlike .find()/.countDocuments(), Mongoose's .aggregate() does NOT cast
  // query values against the schema — getTenantId() returns a plain string,
  // which silently matches zero documents in a $match/$expr stage unless
  // explicitly cast to ObjectId here.
  const tenantObjectId = new mongoose.Types.ObjectId(tenantId);
  const match = { businessId: tenantObjectId };

  if (query.status !== "ALL") match.status = query.status;
  if (query.availability !== "ALL") match.availability = query.availability;

  const dateFilter = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (dateFilter) match.joinedAt = dateFilter;

  if (query.search) {
    const { userIds, pattern } = await resolveSearchMatch(tenantId, query.search);
    match.$or = [{ employeeCode: pattern }, { userId: { $in: userIds } }];
  }

  const skip = (query.page - 1) * query.limit;
  const sort = buildSortOption(
    query.sortBy,
    query.sortOrder,
    DELIVERY_STAFF_SORT_FIELDS,
    DELIVERY_STAFF_DEFAULT_SORT
  );

  const [result] = await DeliveryStaff.aggregate([
    { $match: match },
    { $lookup: { from: User.collection.name, localField: "userId", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
    {
      $lookup: {
        from: Order.collection.name,
        let: { staffId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$businessId", tenantObjectId] },
                  { $eq: ["$deliveryStaffId", "$$staffId"] },
                ],
              },
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              delivered: {
                $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.DELIVERED] }, 1, 0] },
              },
              active: {
                $sum: { $cond: [{ $in: ["$status", ACTIVE_ORDER_STATUSES] }, 1, 0] },
              },
            },
          },
        ],
        as: "deliveryStats",
      },
    },
    {
      $addFields: {
        totalDeliveries: { $ifNull: [{ $arrayElemAt: ["$deliveryStats.total", 0] }, 0] },
        completedDeliveries: {
          $ifNull: [{ $arrayElemAt: ["$deliveryStats.delivered", 0] }, 0],
        },
        activeDeliveries: {
          $ifNull: [{ $arrayElemAt: ["$deliveryStats.active", 0] }, 0],
        },
      },
    },
    {
      $addFields: {
        completionRate: {
          $cond: [
            { $gt: ["$totalDeliveries", 0] },
            { $divide: ["$completedDeliveries", "$totalDeliveries"] },
            0,
          ],
        },
      },
    },
    {
      $facet: {
        data: [
          { $sort: sort },
          { $skip: skip },
          { $limit: query.limit },
          { $project: { deliveryStats: 0 } },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ]);

  const staff = result?.data ?? [];
  const total = result?.totalCount?.[0]?.count ?? 0;

  return {
    deliveryExecutives: staff.map(sanitizeAggregatedDeliveryStaff),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getDeliveryExecutive(user, id) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await findTenantDeliveryStaff(tenantId, id);
  return sanitizeDeliveryStaff(staff);
}

export async function updateDeliveryExecutive(user, id, input) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await findTenantDeliveryStaff(tenantId, id);
  const userDoc = staff.userId;

  if (input.name !== undefined) userDoc.name = input.name;
  if (input.phone !== undefined) userDoc.phone = input.phone;
  if (input.email !== undefined) userDoc.email = input.email;

  try {
    await userDoc.save();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("A staff account with this email already exists");
    }
    throw error;
  }

  if (input.employeeCode !== undefined) staff.employeeCode = input.employeeCode;
  if (input.profilePhotoUrl !== undefined) staff.profilePhotoUrl = input.profilePhotoUrl;
  if (input.joinedAt !== undefined) staff.joinedAt = input.joinedAt;

  try {
    await staff.save();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("An employee with this ID already exists");
    }
    throw error;
  }

  return sanitizeDeliveryStaff(staff);
}

/**
 * Activate/deactivate/suspend. Kept in sync with User.isActive so the
 * existing login gate (authenticateRequest/login checking user.isActive)
 * enforces this without any auth-code changes — an INACTIVE/SUSPENDED
 * executive simply can't authenticate. Non-ACTIVE also bumps
 * refreshTokenVersion so an already-issued session is invalidated promptly
 * rather than waiting out the 15-minute access-token expiry.
 */
export async function setDeliveryExecutiveStatus(user, id, status) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await findTenantDeliveryStaff(tenantId, id);

  staff.status = status;
  staff.userId.isActive = status === DELIVERY_STAFF_STATUS.ACTIVE;
  if (status !== DELIVERY_STAFF_STATUS.ACTIVE) {
    staff.userId.refreshTokenVersion += 1;
  }

  await staff.userId.save();
  await staff.save();
  return sanitizeDeliveryStaff(staff);
}

export async function setDeliveryExecutiveAvailability(user, id, availability) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await findTenantDeliveryStaff(tenantId, id);
  staff.availability = availability;
  await staff.save();
  return sanitizeDeliveryStaff(staff);
}

/**
 * Reuses the existing Order model directly (no Order Management feature
 * built yet) — same approach as getCustomerOrderHistory in
 * customer.service.js. Returns an empty list until Order Management and
 * assignment exist; the endpoint is correct once they do.
 */
export async function getDeliveryExecutiveHistory(user, id, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  await findTenantDeliveryStaff(tenantId, id);

  const filter = { businessId: tenantId, deliveryStaffId: id };
  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    Order.countDocuments(filter),
  ]);

  return {
    history: orders.map((order) => ({
      id: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    })),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Read-only aggregation over the existing Order model — not new delivery-
 * execution logic, just counts by status for orders already denormalized
 * with this executive's deliveryStaffId.
 */
export async function getDeliveryExecutivePerformanceMetrics(user, id) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  await findTenantDeliveryStaff(tenantId, id);

  const filter = { businessId: tenantId, deliveryStaffId: id };

  const [totalAssigned, delivered, activeDeliveries, failedAttempts, cancelled] =
    await Promise.all([
      Order.countDocuments(filter),
      Order.countDocuments({ ...filter, status: ORDER_STATUS.DELIVERED }),
      Order.countDocuments({ ...filter, status: { $in: ACTIVE_ORDER_STATUSES } }),
      Order.countDocuments({ ...filter, status: ORDER_STATUS.DELIVERY_ATTEMPTED }),
      Order.countDocuments({ ...filter, status: ORDER_STATUS.CANCELLED }),
    ]);

  const completionRatePercent =
    totalAssigned > 0 ? Math.round((delivered / totalAssigned) * 1000) / 10 : 0;

  return {
    totalAssigned,
    delivered,
    activeDeliveries,
    failedAttempts,
    cancelled,
    completionRatePercent,
  };
}
