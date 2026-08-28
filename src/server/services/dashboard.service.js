import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import {
  Order,
  Customer,
  Payment,
  Delivery,
  DeliveryStaff,
  User,
  DeliveryAttempt,
} from "@/server/models";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError } from "@/server/errors/AppError";

const RECENT_LIMIT = 10;

// Orders with the delivery executive actively in possession of the order —
// not yet delivered, not just sitting unassigned.
const ACTIVE_DELIVERY_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
];

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

async function getMetrics(businessId, startOfDay) {
  const [
    totalOrdersToday,
    pendingOrders,
    assignedOrders,
    outForDeliveryOrders,
    deliveredToday,
    failedToday,
    retryRequired,
    revenueAgg,
    codPendingAgg,
  ] = await Promise.all([
    Order.countDocuments({ businessId, createdAt: { $gte: startOfDay } }),
    Order.countDocuments({ businessId, status: ORDER_STATUS.PENDING }),
    Order.countDocuments({ businessId, status: ORDER_STATUS.ASSIGNED }),
    Order.countDocuments({
      businessId,
      status: {
        $in: [
          ORDER_STATUS.OUT_FOR_DELIVERY,
          ORDER_STATUS.ARRIVED,
          ORDER_STATUS.OTP_VERIFIED,
        ],
      },
    }),
    Order.countDocuments({
      businessId,
      status: ORDER_STATUS.DELIVERED,
      updatedAt: { $gte: startOfDay },
    }),
    Order.countDocuments({
      businessId,
      status: ORDER_STATUS.DELIVERY_ATTEMPTED,
      updatedAt: { $gte: startOfDay },
    }),
    // Every order currently sitting at DELIVERY_ATTEMPTED, regardless of
    // when it failed — the manager's retry backlog, distinct from
    // failedToday (which is time-boxed to today, mirroring every other
    // "today's" tile on this dashboard).
    Order.countDocuments({ businessId, status: ORDER_STATUS.DELIVERY_ATTEMPTED }),
    Payment.aggregate([
      { $match: { businessId, status: "PAID", paidAt: { $gte: startOfDay } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Payment.aggregate([
      { $match: { businessId, method: "COD", status: "PENDING" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    totalOrdersToday,
    pendingOrders,
    assignedOrders,
    outForDeliveryOrders,
    deliveredOrders: deliveredToday,
    failedDeliveries: failedToday,
    retryRequired,
    todaysRevenue: revenueAgg[0]?.total ?? 0,
    codPendingAmount: codPendingAgg[0]?.total ?? 0,
  };
}

/**
 * The Payment History dashboard section (Phase 3): today's online payments,
 * today's COD, all outstanding pending COD, all outstanding failed
 * payments, and the all-time total collected. Deliberately a separate
 * section/aggregation from getMetrics' existing todaysRevenue/
 * codPendingAmount tiles (kept as-is for the general ops grid) rather than
 * folding in — this needs count+amount pairs and different time-scoping per
 * metric ("today's" for online/COD, all-time/no-filter for pending/failed/
 * total), which a single flat metrics object doesn't cleanly express.
 */
async function getPaymentSummary(businessId, startOfDay) {
  const [onlineTodayAgg, codTodayAgg, pendingCodAgg, failedAgg, totalCollectedAgg] =
    await Promise.all([
      Payment.aggregate([
        {
          $match: {
            businessId,
            method: "ONLINE",
            status: "PAID",
            paidAt: { $gte: startOfDay },
          },
        },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      Payment.aggregate([
        {
          $match: {
            businessId,
            method: "COD",
            status: "PAID",
            paidAt: { $gte: startOfDay },
          },
        },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      Payment.aggregate([
        { $match: { businessId, method: "COD", status: "PENDING" } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      Payment.aggregate([
        { $match: { businessId, status: "FAILED" } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      Payment.aggregate([
        { $match: { businessId, status: "PAID" } },
        { $group: { _id: null, amount: { $sum: "$amount" } } },
      ]),
    ]);

  return {
    todaysOnlinePayments: {
      count: onlineTodayAgg[0]?.count ?? 0,
      amount: onlineTodayAgg[0]?.amount ?? 0,
    },
    todaysCod: {
      count: codTodayAgg[0]?.count ?? 0,
      amount: codTodayAgg[0]?.amount ?? 0,
    },
    pendingCod: {
      count: pendingCodAgg[0]?.count ?? 0,
      amount: pendingCodAgg[0]?.amount ?? 0,
    },
    failedPayments: {
      count: failedAgg[0]?.count ?? 0,
      amount: failedAgg[0]?.amount ?? 0,
    },
    totalCollected: { amount: totalCollectedAgg[0]?.amount ?? 0 },
  };
}

async function getActiveDeliveries(businessId) {
  const rows = await Order.aggregate([
    { $match: { businessId, status: { $in: ACTIVE_DELIVERY_STATUSES } } },
    { $sort: { updatedAt: -1 } },
    { $limit: RECENT_LIMIT },
    {
      $lookup: {
        from: Customer.collection.name,
        localField: "customerId",
        foreignField: "_id",
        as: "customer",
      },
    },
    { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: Delivery.collection.name,
        localField: "deliveryId",
        foreignField: "_id",
        as: "delivery",
      },
    },
    { $unwind: { path: "$delivery", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: DeliveryStaff.collection.name,
        localField: "deliveryStaffId",
        foreignField: "_id",
        as: "staff",
      },
    },
    { $unwind: { path: "$staff", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "staff.userId",
        foreignField: "_id",
        as: "staffUser",
      },
    },
    { $unwind: { path: "$staffUser", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        orderId: "$_id",
        orderNumber: 1,
        customerName: "$customer.name",
        deliveryExecutiveName: "$staffUser.name",
        status: 1,
        amount: "$totalAmount",
        assignedAt: "$delivery.assignedAt",
      },
    },
  ]);

  return rows.map((row) => ({
    orderId: String(row.orderId),
    orderNumber: row.orderNumber,
    customerName: row.customerName ?? "Unknown customer",
    deliveryExecutiveName: row.deliveryExecutiveName ?? null,
    status: row.status,
    amount: row.amount,
    assignedAt: row.assignedAt ?? null,
  }));
}

/**
 * Delivery Attempt & Retry Management's business-dashboard widget: every
 * order currently awaiting a retry decision, with its attempt count,
 * latest failure reason, and current delivery executive — the exact set
 * this task's "Business dashboard" section asks for (Failed deliveries /
 * Retry required / Attempt count / Failure reasons / Delivery executive).
 * The $lookup sub-pipeline (latest DeliveryAttempt per delivery) mirrors
 * this file's existing $lookup-after-$match shape — the outer $match on
 * businessId/status still runs first, same tenantScope-safe pattern every
 * other aggregate in this file already uses.
 */
async function getFailedDeliveries(businessId) {
  const rows = await Order.aggregate([
    { $match: { businessId, status: ORDER_STATUS.DELIVERY_ATTEMPTED } },
    { $sort: { updatedAt: -1 } },
    { $limit: RECENT_LIMIT },
    {
      $lookup: {
        from: Customer.collection.name,
        localField: "customerId",
        foreignField: "_id",
        as: "customer",
      },
    },
    { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: Delivery.collection.name,
        localField: "deliveryId",
        foreignField: "_id",
        as: "delivery",
      },
    },
    { $unwind: { path: "$delivery", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: DeliveryStaff.collection.name,
        localField: "deliveryStaffId",
        foreignField: "_id",
        as: "staff",
      },
    },
    { $unwind: { path: "$staff", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "staff.userId",
        foreignField: "_id",
        as: "staffUser",
      },
    },
    { $unwind: { path: "$staffUser", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: DeliveryAttempt.collection.name,
        let: { deliveryId: "$deliveryId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$deliveryId", "$$deliveryId"] } } },
          { $sort: { attemptNumber: -1 } },
          { $limit: 1 },
        ],
        as: "latestAttempt",
      },
    },
    { $unwind: { path: "$latestAttempt", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        orderId: "$_id",
        orderNumber: 1,
        customerName: "$customer.name",
        deliveryExecutiveName: "$staffUser.name",
        attemptsCount: "$delivery.attemptsCount",
        latestReason: "$latestAttempt.reason",
        latestAttemptAt: "$latestAttempt.attemptedAt",
        scheduledRetryAt: "$delivery.scheduledRetryAt",
      },
    },
  ]);

  return rows.map((row) => ({
    orderId: String(row.orderId),
    orderNumber: row.orderNumber,
    customerName: row.customerName ?? "Unknown customer",
    deliveryExecutiveName: row.deliveryExecutiveName ?? null,
    attemptsCount: row.attemptsCount ?? 0,
    latestReason: row.latestReason ?? null,
    latestAttemptAt: row.latestAttemptAt ?? null,
    scheduledRetryAt: row.scheduledRetryAt ?? null,
  }));
}

async function getRecentOrders(businessId) {
  const rows = await Order.aggregate([
    { $match: { businessId } },
    { $sort: { createdAt: -1 } },
    { $limit: RECENT_LIMIT },
    {
      $lookup: {
        from: Customer.collection.name,
        localField: "customerId",
        foreignField: "_id",
        as: "customer",
      },
    },
    { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: Payment.collection.name,
        localField: "paymentId",
        foreignField: "_id",
        as: "payment",
      },
    },
    { $unwind: { path: "$payment", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        orderId: "$_id",
        orderNumber: 1,
        customerName: "$customer.name",
        amount: "$totalAmount",
        paymentStatus: "$payment.status",
        deliveryStatus: "$status",
        createdAt: 1,
      },
    },
  ]);

  return rows.map((row) => ({
    orderId: String(row.orderId),
    orderNumber: row.orderNumber,
    customerName: row.customerName ?? "Unknown customer",
    amount: row.amount,
    paymentStatus: row.paymentStatus ?? "PENDING",
    deliveryStatus: row.deliveryStatus,
    createdAt: row.createdAt,
  }));
}

function sanitizeDashboardAddress(address) {
  if (!address) return null;
  return {
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    state: address.state ?? null,
    postalCode: address.postalCode ?? null,
    landmark: address.landmark ?? null,
  };
}

/**
 * A delivery executive's own worklist — every order currently assigned to
 * them and not yet delivered/cancelled (same ACTIVE_DELIVERY_STATUSES set
 * used for the business dashboard's active-deliveries list). This is what
 * makes an assignment show up "immediately": there's no caching layer here,
 * a freshly-assigned order is simply already in this set as soon as
 * Delivery Assignment sets Order.status to ASSIGNED.
 */
async function getAssignedDeliveries(businessId, staffId) {
  const rows = await Order.aggregate([
    {
      $match: {
        businessId,
        deliveryStaffId: staffId,
        status: { $in: ACTIVE_DELIVERY_STATUSES },
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $lookup: {
        from: Customer.collection.name,
        localField: "customerId",
        foreignField: "_id",
        as: "customer",
      },
    },
    { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        orderId: "$_id",
        orderNumber: 1,
        customerName: "$customer.name",
        customerPhone: "$customer.phone",
        amount: "$totalAmount",
        status: 1,
        deliveryAddress: 1,
        createdAt: 1,
      },
    },
  ]);

  return rows.map((row) => ({
    orderId: String(row.orderId),
    orderNumber: row.orderNumber,
    customerName: row.customerName ?? "Unknown customer",
    customerPhone: row.customerPhone ?? null,
    amount: row.amount,
    status: row.status,
    address: sanitizeDashboardAddress(row.deliveryAddress),
    createdAt: row.createdAt,
  }));
}

/**
 * Delivery Executive's own dashboard — deliberately scoped to only their
 * own DeliveryStaff profile (via req-authenticated user, never a client-
 * supplied id), unlike getBusinessDashboard which sees the whole tenant.
 */
export async function getDeliveryExecutiveDashboard(user) {
  await connectToDatabase();
  const businessId = new mongoose.Types.ObjectId(getTenantId(user));

  const staff = await DeliveryStaff.findOne({ businessId, userId: user._id });
  if (!staff) {
    throw new NotFoundError("Delivery executive profile not found");
  }

  const deliveries = await getAssignedDeliveries(businessId, staff._id);

  return {
    deliveryExecutive: {
      id: String(staff._id),
      name: user.name,
      employeeCode: staff.employeeCode,
      availability: staff.availability,
    },
    activeDeliveryCount: deliveries.length,
    deliveries,
  };
}

/**
 * The only entry point for dashboard data — businessId always comes from
 * the authenticated user (getTenantId), never from the request.
 */
export async function getBusinessDashboard(user) {
  await connectToDatabase();
  const businessId = new mongoose.Types.ObjectId(getTenantId(user));
  const startOfDay = startOfToday();

  const [metrics, paymentSummary, activeDeliveries, recentOrders, failedDeliveries] =
    await Promise.all([
      getMetrics(businessId, startOfDay),
      getPaymentSummary(businessId, startOfDay),
      getActiveDeliveries(businessId),
      getRecentOrders(businessId),
      getFailedDeliveries(businessId),
    ]);

  return { metrics, paymentSummary, activeDeliveries, recentOrders, failedDeliveries };
}
