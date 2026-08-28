import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Customer, Order, Payment } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ConflictError } from "@/server/errors/AppError";
import { CUSTOMER_STATUS } from "@/server/constants/customerStatus";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";
import {
  escapeRegex,
  buildPagination,
  buildDateRangeFilter,
  buildSortOption,
} from "@/server/utils/queryHelpers";

// Client-input sortBy is validated by a zod enum first (listCustomersQuerySchema)
// and re-checked against this allowlist as a second guard.
const CUSTOMER_SORT_FIELDS = { name: "name", createdAt: "createdAt" };
const CUSTOMER_DEFAULT_SORT = { name: 1 };

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

/**
 * Resolves the caller's own Customer record for the Customer-portal routes.
 * Deliberately the only way those routes ever learn "which customer" — never
 * a client-supplied customerId — so a customer can only ever act as
 * themselves (this feature's hard "do not trust customerId from the
 * frontend" requirement).
 */
export async function resolveOwnCustomer(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await Customer.findOne({
    businessId: tenantId,
    linkedUserId: user._id,
  });
  if (!customer) {
    throw new NotFoundError("Customer account not found");
  }
  return customer;
}

function sanitizeAddress(address) {
  return {
    label: address.label ?? null,
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    state: address.state ?? null,
    postalCode: address.postalCode ?? null,
    latitude: address.geo?.coordinates?.[1] ?? null,
    longitude: address.geo?.coordinates?.[0] ?? null,
    isDefault: Boolean(address.isDefault),
  };
}

function sanitizeCustomer(customer) {
  return {
    id: String(customer._id),
    name: customer.name,
    phone: customer.phone,
    email: customer.email ?? null,
    notes: customer.notes ?? null,
    addresses: (customer.addresses ?? []).map(sanitizeAddress),
    status: customer.isActive ? CUSTOMER_STATUS.ACTIVE : CUSTOMER_STATUS.INACTIVE,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

/**
 * Converts client-shaped addresses (flat latitude/longitude) into the
 * addressSchema's stored shape (GeoJSON `geo`), and normalizes `isDefault`
 * so at most one address carries it — the first one flagged wins; if none
 * is flagged and the list isn't empty, the first address becomes default.
 */
function toAddressDocs(addresses = []) {
  const docs = addresses.map((address) => ({
    label: address.label || undefined,
    line1: address.line1,
    line2: address.line2 || undefined,
    city: address.city,
    state: address.state || undefined,
    postalCode: address.postalCode || undefined,
    geo:
      address.latitude != null && address.longitude != null
        ? { type: "Point", coordinates: [address.longitude, address.latitude] }
        : undefined,
    isDefault: Boolean(address.isDefault),
  }));

  const defaultIndex = docs.findIndex((doc) => doc.isDefault);
  docs.forEach((doc, index) => {
    doc.isDefault = defaultIndex === -1 ? index === 0 : index === defaultIndex;
  });

  return docs;
}

function buildListFilter(tenantId, { search, status, dateFrom, dateTo }) {
  const filter = { businessId: tenantId };
  if (status && status !== "ALL") {
    filter.isActive = status === CUSTOMER_STATUS.ACTIVE;
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { phone: pattern }, { email: pattern }];
  }
  const dateFilter = buildDateRangeFilter(dateFrom, dateTo);
  if (dateFilter) filter.createdAt = dateFilter;
  return filter;
}

/**
 * Loads a customer scoped to the caller's tenant — a bad id or a real id
 * belonging to another business both resolve to 404, never a distinguishable
 * error, so cross-tenant requests can't confirm another business's data exists.
 */
async function findTenantCustomer(tenantId, customerId) {
  if (!mongoose.isValidObjectId(customerId)) {
    throw new NotFoundError("Customer not found");
  }
  const customer = await Customer.findOne({ _id: customerId, businessId: tenantId });
  if (!customer) {
    throw new NotFoundError("Customer not found");
  }
  return customer;
}

export async function createCustomer(user, input, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);

  try {
    const customer = await Customer.create({
      businessId: tenantId,
      name: input.name,
      phone: input.phone,
      email: input.email,
      notes: input.notes,
      addresses: toAddressDocs(input.addresses),
    });
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.CUSTOMER_CREATED,
      entityType: AUDIT_ENTITY_TYPE.CUSTOMER,
      entityId: customer._id,
      entityLabel: customer.name,
      businessId: tenantId,
      newState: { name: customer.name, phone: customer.phone, email: customer.email },
      meta,
    });
    return sanitizeCustomer(customer);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("A customer with this phone number already exists");
    }
    throw error;
  }
}

function sanitizeAggregatedCustomer(customer) {
  return {
    ...sanitizeCustomer(customer),
    totalOrders: customer.totalOrders,
    totalSpent: customer.totalSpent,
  };
}

/**
 * Listing is a single aggregation (not a plain find+count) so the Customers
 * table can show each customer's order count and lifetime spend without an
 * N+1 query per row — same approach and same
 * .aggregate()-doesn't-auto-cast-businessId caveat as
 * deliveryStaff.service.js's listDeliveryExecutives. "Spent" is summed from
 * Payment (status PAID), not Order.totalAmount, so it means money actually
 * collected — consistent with dashboard.service.js's own revenue tiles,
 * which also sum Payment.amount where status is PAID rather than order
 * totals that may include cancelled/unpaid orders.
 */
export async function listCustomers(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = buildListFilter(tenantId, query);
  const tenantObjectId = new mongoose.Types.ObjectId(tenantId);
  const match = { ...filter, businessId: tenantObjectId };
  const skip = (query.page - 1) * query.limit;
  const sort = buildSortOption(
    query.sortBy,
    query.sortOrder,
    CUSTOMER_SORT_FIELDS,
    CUSTOMER_DEFAULT_SORT
  );

  const [result] = await Customer.aggregate([
    { $match: match },
    {
      $lookup: {
        from: Order.collection.name,
        let: { customerId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$businessId", tenantObjectId] },
                  { $eq: ["$customerId", "$$customerId"] },
                ],
              },
            },
          },
          { $group: { _id: null, total: { $sum: 1 } } },
        ],
        as: "orderStats",
      },
    },
    {
      $lookup: {
        from: Payment.collection.name,
        let: { customerId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$businessId", tenantObjectId] },
                  { $eq: ["$customerId", "$$customerId"] },
                  { $eq: ["$status", "PAID"] },
                ],
              },
            },
          },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ],
        as: "paymentStats",
      },
    },
    {
      $addFields: {
        totalOrders: { $ifNull: [{ $arrayElemAt: ["$orderStats.total", 0] }, 0] },
        totalSpent: { $ifNull: [{ $arrayElemAt: ["$paymentStats.total", 0] }, 0] },
      },
    },
    {
      $facet: {
        data: [
          { $sort: sort },
          { $skip: skip },
          { $limit: query.limit },
          { $project: { orderStats: 0, paymentStats: 0 } },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ]);

  const customers = result?.data ?? [];
  const total = result?.totalCount?.[0]?.count ?? 0;

  return {
    customers: customers.map(sanitizeAggregatedCustomer),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getCustomer(user, customerId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await findTenantCustomer(tenantId, customerId);
  return sanitizeCustomer(customer);
}

export async function updateCustomer(user, customerId, input, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await findTenantCustomer(tenantId, customerId);
  const previousState = {
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
  };

  if (input.name !== undefined) customer.name = input.name;
  if (input.phone !== undefined) customer.phone = input.phone;
  if (input.email !== undefined) customer.email = input.email;
  if (input.notes !== undefined) customer.notes = input.notes;
  if (input.addresses !== undefined) customer.addresses = toAddressDocs(input.addresses);

  try {
    await customer.save();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("A customer with this phone number already exists");
    }
    throw error;
  }

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.CUSTOMER_UPDATED,
    entityType: AUDIT_ENTITY_TYPE.CUSTOMER,
    entityId: customer._id,
    entityLabel: customer.name,
    businessId: tenantId,
    previousState,
    newState: { name: customer.name, phone: customer.phone, email: customer.email },
    meta,
  });

  return sanitizeCustomer(customer);
}

export async function setCustomerStatus(user, customerId, status) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await findTenantCustomer(tenantId, customerId);
  customer.isActive = status === CUSTOMER_STATUS.ACTIVE;
  await customer.save();
  return sanitizeCustomer(customer);
}

export async function getCustomerOrderHistory(user, customerId, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  // Confirms the customer belongs to this tenant before touching Order, so
  // a cross-tenant customerId 404s instead of returning an empty order list.
  await findTenantCustomer(tenantId, customerId);

  const filter = { businessId: tenantId, customerId };
  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    Order.countDocuments(filter),
  ]);

  return {
    orders: orders.map((order) => ({
      id: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
    })),
    pagination: buildPagination(query.page, query.limit, total),
  };
}
