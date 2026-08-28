import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import {
  Order,
  Payment,
  Delivery,
  DeliveryStaff,
  User,
  DeliveryAttempt,
} from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { ORDER_STATUS, ORDER_STATUS_VALUES } from "@/server/constants/orderStatus";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import { PAYMENT_METHOD } from "@/server/constants/paymentMethod";
import {
  resolveAnalyticsDateRange,
  getLocalUtcOffset,
  buildLocalDayKeys,
} from "@/server/utils/dateRange";

const MS_PER_MINUTE = 60_000;

function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Every count/status metric (total, delivered, failed, cancelled, status
 * distribution, average delivery time, success rate) is scoped by
 * Order.createdAt — "of the orders placed in this period, what happened to
 * them" — a single date dimension shared across all of them so the numbers
 * stay mutually consistent (they always sum back to totalOrders). Revenue
 * and COD collected deliberately use Payment.paidAt instead (see
 * getRevenueByDay) since "revenue in this period" means money that actually
 * came in during the period, not money owed on orders placed in it —
 * mirrors dashboard.service.js's existing paidAt-based revenue definition.
 */
async function getStatusCounts(businessId, from, to) {
  const rows = await Order.aggregate([
    { $match: { businessId, createdAt: { $gte: from, $lte: to } } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);

  const counts = Object.fromEntries(ORDER_STATUS_VALUES.map((status) => [status, 0]));
  rows.forEach((row) => {
    counts[row._id] = row.count;
  });

  const totalOrders = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { counts, totalOrders };
}

async function getOrdersByDayRows(businessId, from, to, timezone) {
  return Order.aggregate([
    { $match: { businessId, createdAt: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone } },
        count: { $sum: 1 },
      },
    },
  ]);
}

/**
 * One aggregation covers three outputs: total revenue, total COD collected,
 * and the day-bucketed revenue series — all derived from the same PAID-
 * payments-in-range scan rather than three separate passes over Payment.
 * COD sums `cod.collectedAmount` (the cash actually handed over, which can
 * legitimately differ from the order total — see payment.service.js's
 * recordCodCollection) rather than `amount`, so "COD collected" reflects
 * real cash received, not the expected order total.
 */
async function getRevenueByDayRows(businessId, from, to, timezone) {
  return Payment.aggregate([
    {
      $match: {
        businessId,
        status: PAYMENT_STATUS.PAID,
        paidAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$paidAt", timezone } },
        revenue: { $sum: "$amount" },
        codCollected: {
          $sum: {
            $cond: [
              { $eq: ["$method", PAYMENT_METHOD.COD] },
              { $ifNull: ["$cod.collectedAmount", "$amount"] },
              0,
            ],
          },
        },
      },
    },
  ]);
}

/**
 * Delivery.createdAt is used as the order-placement date here (not
 * Order.createdAt) purely to avoid an extra join — both are written in the
 * same service call (Order.model.js's comment on deliveryId), so they're
 * the same instant in practice.
 */
async function getAvgDeliveryTimeMinutes(businessId, from, to) {
  const rows = await Delivery.aggregate([
    {
      $match: {
        businessId,
        status: ORDER_STATUS.DELIVERED,
        createdAt: { $gte: from, $lte: to },
        deliveredAt: { $ne: null },
      },
    },
    {
      $group: {
        _id: null,
        avgMs: { $avg: { $subtract: ["$deliveredAt", "$createdAt"] } },
      },
    },
  ]);

  const avgMs = rows[0]?.avgMs ?? 0;
  return round1(avgMs / MS_PER_MINUTE);
}

/**
 * Grouped by the Order's denormalized deliveryStaffId (set at assignment —
 * deliveryAssignment.service.js), joined to Delivery only for deliveredAt
 * (per-executive delivery time) and to DeliveryStaff/User for display name —
 * same $lookup-after-$match shape as dashboard.service.js's
 * getActiveDeliveries, so the join only ever runs over already
 * businessId+date-scoped rows.
 */
async function getExecutivePerformanceRows(businessId, from, to) {
  const rows = await Order.aggregate([
    {
      $match: {
        businessId,
        createdAt: { $gte: from, $lte: to },
        deliveryStaffId: { $ne: null },
      },
    },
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
      $group: {
        _id: "$deliveryStaffId",
        assigned: { $sum: 1 },
        delivered: {
          $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.DELIVERED] }, 1, 0] },
        },
        failed: {
          $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.DELIVERY_ATTEMPTED] }, 1, 0] },
        },
        cancelled: {
          $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.CANCELLED] }, 1, 0] },
        },
        deliveryTimeMsSum: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", ORDER_STATUS.DELIVERED] },
                  { $ne: ["$delivery.deliveredAt", null] },
                ],
              },
              { $subtract: ["$delivery.deliveredAt", "$createdAt"] },
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: DeliveryStaff.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "staff",
      },
    },
    { $unwind: "$staff" },
    {
      $lookup: {
        from: User.collection.name,
        localField: "staff.userId",
        foreignField: "_id",
        as: "staffUser",
      },
    },
    { $unwind: "$staffUser" },
    {
      $project: {
        _id: 0,
        deliveryStaffId: "$_id",
        name: "$staffUser.name",
        employeeCode: "$staff.employeeCode",
        assigned: 1,
        delivered: 1,
        failed: 1,
        cancelled: 1,
        deliveryTimeMsSum: 1,
      },
    },
    { $sort: { delivered: -1, assigned: -1 } },
  ]);

  return rows.map((row) => ({
    deliveryStaffId: String(row.deliveryStaffId),
    name: row.name,
    employeeCode: row.employeeCode,
    assigned: row.assigned,
    delivered: row.delivered,
    failed: row.failed,
    cancelled: row.cancelled,
    avgDeliveryTimeMinutes:
      row.delivered > 0
        ? round1(row.deliveryTimeMsSum / row.delivered / MS_PER_MINUTE)
        : 0,
    successRatePercent:
      row.assigned > 0 ? Math.round((row.delivered / row.assigned) * 1000) / 10 : 0,
  }));
}

/**
 * Delivery Attempt & Retry Management's "failure reason statistics"
 * requirement — real counts/percentages straight from DeliveryAttempt,
 * never fabricated. Scoped by attemptedAt (the domain event time, not
 * createdAt) within the same [from, to] window every other analytics
 * number uses, so it stays comparable to the period's other metrics.
 */
async function getFailureReasonStats(businessId, from, to) {
  const rows = await DeliveryAttempt.aggregate([
    { $match: { businessId, attemptedAt: { $gte: from, $lte: to } } },
    { $group: { _id: "$reason", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return rows.map((row) => ({
    reason: row._id,
    count: row.count,
    percent: total > 0 ? Math.round((row.count / total) * 1000) / 10 : 0,
  }));
}

function mergeDaySeries(dayKeys, rows, valueKeys) {
  const rowByDay = new Map(rows.map((row) => [row._id, row]));
  return dayKeys.map((date) => {
    const row = rowByDay.get(date);
    const entry = { date };
    valueKeys.forEach((key) => {
      entry[key] = row?.[key] ?? 0;
    });
    return entry;
  });
}

/**
 * The only entry point for analytics data — businessId always comes from
 * the authenticated user (getTenantId), never from the request, and every
 * aggregate below leads with a $match on it (tenantScope plugin's aggregate
 * guard refuses anything that doesn't).
 */
export async function getBusinessAnalytics(user, query) {
  await connectToDatabase();
  const businessId = new mongoose.Types.ObjectId(getTenantId(user));
  const { from, to } = resolveAnalyticsDateRange(query);
  const timezone = getLocalUtcOffset();

  const [
    statusResult,
    ordersByDayRows,
    revenueByDayRows,
    avgDeliveryTimeMinutes,
    executives,
    failureReasonStats,
  ] = await Promise.all([
    getStatusCounts(businessId, from, to),
    getOrdersByDayRows(businessId, from, to, timezone),
    getRevenueByDayRows(businessId, from, to, timezone),
    getAvgDeliveryTimeMinutes(businessId, from, to),
    getExecutivePerformanceRows(businessId, from, to),
    getFailureReasonStats(businessId, from, to),
  ]);

  const { counts, totalOrders } = statusResult;
  const deliveredOrders = counts[ORDER_STATUS.DELIVERED];
  const failedDeliveries = counts[ORDER_STATUS.DELIVERY_ATTEMPTED];
  const cancelledOrders = counts[ORDER_STATUS.CANCELLED];
  const revenue = revenueByDayRows.reduce((sum, row) => sum + row.revenue, 0);
  const codCollected = revenueByDayRows.reduce((sum, row) => sum + row.codCollected, 0);
  const deliverySuccessRatePercent =
    totalOrders > 0 ? Math.round((deliveredOrders / totalOrders) * 1000) / 10 : 0;

  const dayKeys = buildLocalDayKeys(from, to);

  return {
    range: { range: query.range, from: from.toISOString(), to: to.toISOString() },
    metrics: {
      totalOrders,
      deliveredOrders,
      failedDeliveries,
      cancelledOrders,
      revenue,
      codCollected,
      avgDeliveryTimeMinutes,
      deliverySuccessRatePercent,
    },
    ordersByDay: mergeDaySeries(dayKeys, ordersByDayRows, ["count"]),
    revenueByDay: mergeDaySeries(dayKeys, revenueByDayRows, ["revenue", "codCollected"]),
    statusDistribution: ORDER_STATUS_VALUES.map((status) => ({
      status,
      count: counts[status],
    })),
    deliveryExecutivePerformance: executives,
    failureReasonStats,
  };
}
