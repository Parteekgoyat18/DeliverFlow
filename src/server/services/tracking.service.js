import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Order, Customer, DeliveryStaff, User } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import {
  ConflictError,
  TooManyRequestsError,
  ValidationError,
} from "@/server/errors/AppError";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import {
  LOCATION_MIN_INTERVAL_SECONDS,
  LOCATION_MAX_ACCURACY_METERS,
} from "@/server/constants/tracking";
import { loadOwnStaffProfile } from "@/server/services/deliveryExecution.service";

// Orders the executive is actively working — mirrors the same set already
// duplicated in dashboard.service.js/deliveryExecution.service.js/
// deliveryStaff.service.js (each has its own copy for its own query shape;
// this file follows the same established convention rather than
// introducing a new shared import for one array).
const ACTIVE_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
];

async function countActiveDeliveries(tenantId, staffId) {
  return Order.countDocuments({
    businessId: tenantId,
    deliveryStaffId: staffId,
    status: { $in: ACTIVE_STATUSES },
  });
}

/**
 * Lightweight poll target for LocationTracker.jsx — "should I even be
 * capturing a location right now". Deliberately its own cheap endpoint
 * rather than reusing getDeliveryExecutiveDashboard: the tracker needs to
 * check this before ever touching navigator.geolocation (which is what
 * "do not continuously track users when they are off duty" actually means
 * — the device's location hardware must not be woken at all while off
 * duty, not merely "don't persist the result").
 */
export async function getMyTrackingStatus(user) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const activeDeliveryCount = await countActiveDeliveries(tenantId, staff._id);
  return { hasActiveDelivery: activeDeliveryCount > 0, activeDeliveryCount };
}

/**
 * Executive-side write. Re-checked here independently of
 * getMyTrackingStatus (a client could theoretically call this directly) —
 * the server never trusts "the client said it has an active delivery",
 * it re-derives that fact from Order itself on every write. This is the
 * enforcement side of "do not continuously track off duty": even a
 * tampered/misbehaving client cannot persist a location while the
 * executive has no active delivery.
 *
 * Rate limiting is a plain DB-field cooldown (staff.locationUpdatedAt),
 * the same shape as the OTP resend cooldown in deliveryExecution.service.js
 * — deliberately not an in-memory token bucket, since that wouldn't survive
 * across separate serverless invocations anyway (PROGRESS.md's hosting
 * notes flag this app for serverless deployment).
 */
export async function updateMyLocation(user, { latitude, longitude, accuracyMeters }) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);

  const activeDeliveryCount = await countActiveDeliveries(tenantId, staff._id);
  if (activeDeliveryCount === 0) {
    throw new ConflictError(
      "Location updates are only accepted while you have an active delivery",
      "NO_ACTIVE_DELIVERY"
    );
  }

  if (accuracyMeters > LOCATION_MAX_ACCURACY_METERS) {
    throw new ValidationError(
      `Location accuracy too low (±${Math.round(accuracyMeters)}m) to record`
    );
  }

  if (staff.locationUpdatedAt) {
    const elapsedMs = Date.now() - staff.locationUpdatedAt.getTime();
    const minIntervalMs = LOCATION_MIN_INTERVAL_SECONDS * 1000;
    if (elapsedMs < minIntervalMs) {
      throw new TooManyRequestsError(
        `Location updates are limited to once every ${LOCATION_MIN_INTERVAL_SECONDS}s`,
        "LOCATION_UPDATE_TOO_FREQUENT"
      );
    }
  }

  staff.currentLocation = { type: "Point", coordinates: [longitude, latitude] };
  staff.locationAccuracyMeters = accuracyMeters;
  staff.locationUpdatedAt = new Date();
  await staff.save();

  return { locationUpdatedAt: staff.locationUpdatedAt };
}

function toLatLng(geoPoint) {
  const coordinates = geoPoint?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  return { longitude: coordinates[0], latitude: coordinates[1] };
}

/**
 * Business Owner/Manager read: every currently-active delivery plus the
 * assigned executive's latest known location, if any has been captured.
 * Unpaginated by design (mirrors delivery-staff/available's reasoning) — a
 * live-ops view wants every active delivery at once, not a paged table, and
 * this set is naturally bounded by how many deliveries a business has in
 * flight at one time.
 *
 * This never runs for CUSTOMER — the route this backs is
 * BUSINESS_OWNER/BUSINESS_MANAGER-only (withRole), and no customer-facing
 * route anywhere in this codebase calls into this file. That is the whole
 * enforcement of "do not expose a delivery executive's location to
 * customers unless explicitly required" — there is simply no code path
 * from a customer request to a DeliveryStaff.currentLocation read.
 *
 * Kept as a plain read returning the current snapshot, not coupled to any
 * particular transport — the route above polls it today, but a future
 * WebSocket/SSE push would just call this same function after each write
 * in updateMyLocation and publish the result, with nothing here needing to
 * change.
 */
export async function listActiveDeliveryLocations(user) {
  await connectToDatabase();
  const businessId = new mongoose.Types.ObjectId(getTenantId(user));

  const rows = await Order.aggregate([
    { $match: { businessId, status: { $in: ACTIVE_STATUSES } } },
    { $sort: { updatedAt: -1 } },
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
        staffId: "$staff._id",
        staffName: "$staffUser.name",
        staffPhone: "$staffUser.phone",
        status: 1,
        updatedAt: 1,
        currentLocation: "$staff.currentLocation",
        locationAccuracyMeters: "$staff.locationAccuracyMeters",
        locationUpdatedAt: "$staff.locationUpdatedAt",
      },
    },
  ]);

  return rows.map((row) => {
    const latLng = toLatLng(row.currentLocation);
    return {
      orderId: String(row.orderId),
      orderNumber: row.orderNumber,
      customerName: row.customerName ?? "Unknown customer",
      deliveryExecutive: row.staffId
        ? {
            id: String(row.staffId),
            name: row.staffName ?? "Unknown",
            phone: row.staffPhone ?? null,
          }
        : null,
      status: row.status,
      updatedAt: row.updatedAt,
      location:
        latLng && row.locationUpdatedAt
          ? {
              latitude: latLng.latitude,
              longitude: latLng.longitude,
              accuracyMeters: row.locationAccuracyMeters ?? null,
              lastUpdatedAt: row.locationUpdatedAt,
            }
          : null,
    };
  });
}
