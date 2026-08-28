import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import {
  Order,
  Customer,
  DeliveryStaff,
  ProofOfDelivery,
  Delivery,
  DeliveryAttempt,
} from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  ValidationError,
  TooManyRequestsError,
} from "@/server/errors/AppError";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import {
  OTP_TTL_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/server/constants/otp";
import {
  GPS_MAX_ACCURACY_METERS,
  GPS_MAX_DISTANCE_METERS,
  PHOTO_MAX_BYTES,
  SIGNATURE_MAX_BYTES,
} from "@/server/constants/proofOfDelivery";
import { generateOtpCode, hashOtpCode, compareOtpCode } from "@/server/utils/otp";
import { haversineDistanceMeters } from "@/server/utils/geo";
import { decodeProofImage } from "@/server/utils/proofImage";
import { uploadProofAsset } from "@/server/services/storage.service";
import { sendOtpNotification } from "@/server/services/notification.service";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import { getOrder } from "@/server/services/order.service";
import { recordCodCollection } from "@/server/services/payment.service";
import { getBusinessConfig } from "@/server/services/business.service";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

// Orders the executive is still actively working (mirrors
// dashboard.service.js's ACTIVE_DELIVERY_STATUSES — kept as a separate copy
// here since this service's "My Deliveries" list has its own pagination/
// scope needs, distinct from the unpaginated dashboard worklist widget).
const ACTIVE_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.ARRIVED,
  ORDER_STATUS.OTP_VERIFIED,
];
const HISTORY_STATUSES = [
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.DELIVERY_ATTEMPTED,
];
// Cash can only be collected once the executive has confirmed they're
// genuinely with the right customer (OTP_VERIFIED) — the same trust
// boundary photo/signature/GPS capture already uses — through to DELIVERED,
// in case collection happens just after completion instead of just before.
const COD_COLLECTABLE_STATUSES = [ORDER_STATUS.OTP_VERIFIED, ORDER_STATUS.DELIVERED];
// A failed delivery can only be reported while the executive is genuinely
// out with the order — matches this feature's explicit "only when
// OUT_FOR_DELIVERY or ARRIVED" requirement.
const ATTEMPTABLE_STATUSES = [ORDER_STATUS.OUT_FOR_DELIVERY, ORDER_STATUS.ARRIVED];

function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

function sanitizeDeliveryAddress(address) {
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
 * Every executive-facing action in this service starts from these two
 * checks — the executive's own DeliveryStaff profile, and the order both
 * scoped to their tenant AND assigned to *them specifically*. This is what
 * makes "modify another executive's delivery", "complete a delivery for
 * another business", and "mark an unassigned order as delivered" all
 * impossible: an unassigned order has deliveryStaffId === null, which can
 * never match a real staff._id, so it's rejected the same way another
 * executive's order is.
 *
 * Exported: reused by tracking.service.js, same pattern as
 * orderStateMachine.service.js's exported loadAssignableStaff.
 */
export async function loadOwnStaffProfile(user, tenantId) {
  const staff = await DeliveryStaff.findOne({ businessId: tenantId, userId: user._id });
  if (!staff) {
    throw new NotFoundError("Delivery executive profile not found");
  }
  return staff;
}

async function loadOwnOrder(tenantId, staff, orderId) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new NotFoundError("Delivery not found");
  }
  const order = await Order.findOne({ _id: orderId, businessId: tenantId });
  if (!order) {
    throw new NotFoundError("Delivery not found");
  }
  if (!order.deliveryStaffId || String(order.deliveryStaffId) !== String(staff._id)) {
    throw new ForbiddenError("This delivery is not assigned to you");
  }
  return order;
}

function assertCurrentStatus(order, expectedStatus, actionLabel) {
  if (order.status !== expectedStatus) {
    throw new ConflictError(
      `Cannot ${actionLabel} — this delivery is currently ${order.status}`,
      "INVALID_STATUS_TRANSITION"
    );
  }
}

/**
 * Proof fields (OTP aside, which locks itself via status) become immutable
 * the instant the delivery is completed — the only way to change them after
 * that is the administrative correction process (order.service.js's
 * correctProofOfDelivery), never this executive-facing path again.
 */
function assertProofMutable(proof) {
  if (proof?.completedAt) {
    throw new ConflictError(
      "Proof of delivery is already complete and can only be changed via an administrative correction",
      "PROOF_ALREADY_COMPLETED"
    );
  }
}

async function loadOwnProof(tenantId, order) {
  const proof = await ProofOfDelivery.findOne({
    businessId: tenantId,
    deliveryId: order.deliveryId,
  });
  if (!proof) {
    throw new NotFoundError("Proof of delivery not found for this order");
  }
  return proof;
}

/**
 * Generates a fresh OTP for this delivery's arrival, hashes it (never
 * stored as plaintext), and dispatches it to the customer via
 * notification.service.js. Rate-limited on the issuance side by a cooldown
 * so "mark arrived" can't be spammed to endlessly re-notify the customer —
 * the complementary attempt-limit lives on the verification side
 * (verifyDeliveryOtp). Safe to call more than once while the order is
 * ARRIVED: each call (after the cooldown) issues a new code, which doubles
 * as "resend" if the previous one expired or the customer didn't receive it.
 */
async function issueDeliveryOtp(tenantId, staff, order) {
  const existing = await ProofOfDelivery.findOne(
    { businessId: tenantId, deliveryId: order.deliveryId },
    { "otp.lastIssuedAt": 1 }
  );
  if (existing?.otp?.lastIssuedAt) {
    const elapsedMs = Date.now() - existing.otp.lastIssuedAt.getTime();
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      throw new TooManyRequestsError(
        `Please wait ${waitSeconds}s before requesting another code`,
        "OTP_RESEND_COOLDOWN"
      );
    }
  }

  const code = generateOtpCode();
  const codeHash = await hashOtpCode(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await ProofOfDelivery.findOneAndUpdate(
    { businessId: tenantId, deliveryId: order.deliveryId },
    {
      $set: {
        businessId: tenantId,
        deliveryId: order.deliveryId,
        orderId: order._id,
        capturedBy: staff._id,
        otp: {
          codeHash,
          expiresAt,
          verifiedAt: null,
          attempts: 0,
          lastIssuedAt: new Date(),
        },
      },
    },
    { upsert: true }
  );

  const customer = await Customer.findOne({
    businessId: tenantId,
    _id: order.customerId,
  });
  if (customer) {
    await sendOtpNotification({ tenantId, order, customer, code });
  }
}

/**
 * Business Settings' "Required delivery OTP" toggle, off. Rather than
 * teaching the order-status graph a second path, this reuses the exact same
 * ARRIVED -> OTP_VERIFIED edge the real verification flow already uses
 * (ORDER_STATUS_TRANSITIONS) — it's just driven automatically instead of by
 * a customer-entered code. `proof.otp.verifiedAt` is set the same way real
 * verification sets it, so completeDelivery's "missing: OTP verification"
 * check can't tell the two paths apart, and there's nothing left for
 * verifyDeliveryOtp to do afterward (the order has already moved on).
 */
async function autoVerifyOtp(tenantId, staff, order) {
  await ProofOfDelivery.findOneAndUpdate(
    { businessId: tenantId, deliveryId: order.deliveryId },
    {
      $set: {
        businessId: tenantId,
        deliveryId: order.deliveryId,
        orderId: order._id,
        capturedBy: staff._id,
        "otp.verifiedAt": new Date(),
      },
    },
    { upsert: true }
  );
}

/**
 * The Delivery Executive's own worklist, paginated and split into ACTIVE
 * (assigned through otp-verified, not yet delivered) vs HISTORY (delivered/
 * cancelled/attempted) — the two screens this feature asks for ("view
 * assigned deliveries" and "delivery history"). Plain find + count, not an
 * aggregation pipeline, matching this codebase's established preference
 * (PROGRESS.md) for aggregation only inside dashboard.service.js.
 */
export async function listMyDeliveries(user, { scope, page, limit }) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);

  const statuses = scope === "HISTORY" ? HISTORY_STATUSES : ACTIVE_STATUSES;
  const filter = {
    businessId: tenantId,
    deliveryStaffId: staff._id,
    status: { $in: statuses },
  };

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  const customerIds = [...new Set(orders.map((order) => String(order.customerId)))];
  const customers = customerIds.length
    ? await Customer.find({ businessId: tenantId, _id: { $in: customerIds } })
    : [];
  const customerMap = new Map(customers.map((c) => [String(c._id), c]));

  return {
    deliveries: orders.map((order) => {
      const customer = customerMap.get(String(order.customerId));
      return {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        customerName: customer?.name ?? "Unknown customer",
        customerPhone: customer?.phone ?? null,
        address: sanitizeDeliveryAddress(order.deliveryAddress),
        amount: order.totalAmount,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      };
    }),
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Full delivery detail for the executive's own order — reuses
 * order.service.js's getOrder for the exact same shape the manager-facing
 * OrderDetail already renders (customer/address/items/payment/timeline).
 * Unlike the old plaintext-relay design, getOrder() no longer exposes the
 * OTP code at all (it's hashed), so there's nothing left to strip here —
 * the executive genuinely cannot read it from any API response.
 */
export async function getMyDeliveryDetail(user, orderId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  await loadOwnOrder(tenantId, staff, orderId);
  return getOrder(user, orderId);
}

export async function startDelivery(user, orderId, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(order, ORDER_STATUS.ASSIGNED, "start this delivery");

  await changeOrderStatus(
    user,
    orderId,
    { toStatus: ORDER_STATUS.OUT_FOR_DELIVERY, expectedStatus: ORDER_STATUS.ASSIGNED },
    meta
  );
  return getMyDeliveryDetail(user, orderId);
}

/**
 * OUT_FOR_DELIVERY -> ARRIVED, then issues the OTP the customer receives
 * through the notification system — unless Business Settings has "Required
 * delivery OTP" switched off, in which case this immediately auto-verifies
 * (ARRIVED -> OTP_VERIFIED) instead of stopping to wait for a code; see
 * autoVerifyOtp above. When OTP is required, also callable again while
 * already ARRIVED (no further status change) purely to reissue/resend the
 * code, subject to the resend cooldown.
 */
export async function markArrived(user, orderId, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  const { deliverySettings } = await getBusinessConfig(tenantId);

  if (order.status === ORDER_STATUS.OUT_FOR_DELIVERY) {
    await changeOrderStatus(
      user,
      orderId,
      { toStatus: ORDER_STATUS.ARRIVED, expectedStatus: ORDER_STATUS.OUT_FOR_DELIVERY },
      meta
    );
  } else if (order.status !== ORDER_STATUS.ARRIVED) {
    throw new ConflictError(
      `Cannot mark arrived — this delivery is currently ${order.status}`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  if (deliverySettings.otpRequired) {
    await issueDeliveryOtp(tenantId, staff, order);
  } else {
    await autoVerifyOtp(tenantId, staff, order);
    await changeOrderStatus(
      user,
      orderId,
      { toStatus: ORDER_STATUS.OTP_VERIFIED, expectedStatus: ORDER_STATUS.ARRIVED },
      meta
    );
  }
  return getMyDeliveryDetail(user, orderId);
}

export async function verifyDeliveryOtp(user, orderId, code, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(order, ORDER_STATUS.ARRIVED, "verify the OTP for this delivery");

  const proof = await ProofOfDelivery.findOne({
    businessId: tenantId,
    deliveryId: order.deliveryId,
  }).select("+otp.codeHash");

  if (!proof?.otp?.codeHash || !proof.otp.expiresAt || proof.otp.expiresAt < new Date()) {
    throw new ConflictError(
      "This code has expired — mark arrived again to get a new one",
      "OTP_EXPIRED"
    );
  }

  if (proof.otp.attempts >= OTP_MAX_ATTEMPTS) {
    throw new TooManyRequestsError(
      "Too many incorrect attempts — mark arrived again to get a new code",
      "OTP_LOCKED"
    );
  }

  const isMatch = await compareOtpCode(code, proof.otp.codeHash);
  if (!isMatch) {
    proof.otp.attempts += 1;
    await proof.save();
    throw new ConflictError("Incorrect code — please try again", "OTP_INVALID");
  }

  proof.otp.verifiedAt = new Date();
  await proof.save();

  await changeOrderStatus(
    user,
    orderId,
    { toStatus: ORDER_STATUS.OTP_VERIFIED, expectedStatus: ORDER_STATUS.ARRIVED },
    meta
  );
  return getMyDeliveryDetail(user, orderId);
}

/**
 * Photo, signature, and GPS capture are only allowed once the OTP is
 * verified (the natural "confirmed we're with the right customer, now
 * collect evidence" order) and before completion locks the record. Each
 * function loads-and-guards independently rather than sharing a combined
 * helper with completeDelivery, since each has a distinct payload shape.
 */
export async function captureDeliveryPhoto(user, orderId, { imageDataUri }) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(order, ORDER_STATUS.OTP_VERIFIED, "capture a delivery photo for");
  const proof = await loadOwnProof(tenantId, order);
  assertProofMutable(proof);

  const { contentType, buffer } = decodeProofImage(imageDataUri, PHOTO_MAX_BYTES);
  const { storageKey } = await uploadProofAsset({
    tenantId,
    deliveryId: order.deliveryId,
    kind: "photo",
    buffer,
    contentType,
  });

  proof.photoStorageKey = storageKey;
  proof.photoCapturedAt = new Date();
  await proof.save();
  return getMyDeliveryDetail(user, orderId);
}

export async function captureDeliverySignature(user, orderId, { imageDataUri }) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(
    order,
    ORDER_STATUS.OTP_VERIFIED,
    "capture a customer signature for"
  );
  const proof = await loadOwnProof(tenantId, order);
  assertProofMutable(proof);

  const { contentType, buffer } = decodeProofImage(imageDataUri, SIGNATURE_MAX_BYTES);
  const { storageKey } = await uploadProofAsset({
    tenantId,
    deliveryId: order.deliveryId,
    kind: "signature",
    buffer,
    contentType,
  });

  proof.signatureStorageKey = storageKey;
  proof.signatureCapturedAt = new Date();
  await proof.save();
  return getMyDeliveryDetail(user, orderId);
}

/**
 * GPS is the one capture step with an anti-spoofing requirement (this
 * feature's explicit "do not allow the delivery executive to manually fake
 * GPS coordinates through request payloads"). Full spoofing defense would
 * need native platform attestation (Play Integrity/DeviceCheck), which is
 * out of reach for a web app — what's implemented here catches naive
 * payload tampering: the server (a) stamps its own capturedAt, never
 * trusting a client-supplied time; (b) requires a plausible device-reported
 * accuracy; (c) when the order's delivery address has known coordinates,
 * rejects a reading implausibly far from them.
 */
export async function captureDeliveryGps(
  user,
  orderId,
  { latitude, longitude, accuracyMeters }
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(order, ORDER_STATUS.OTP_VERIFIED, "record GPS location for");
  const proof = await loadOwnProof(tenantId, order);
  assertProofMutable(proof);

  if (accuracyMeters > GPS_MAX_ACCURACY_METERS) {
    throw new ValidationError(
      `Location accuracy too low (±${Math.round(accuracyMeters)}m) — move to an open area and try again`
    );
  }

  const referenceCoordinates = order.deliveryAddress?.geo?.coordinates;
  const hasRealReference =
    Array.isArray(referenceCoordinates) &&
    referenceCoordinates.length === 2 &&
    !(referenceCoordinates[0] === 0 && referenceCoordinates[1] === 0);

  if (hasRealReference) {
    const distanceMeters = haversineDistanceMeters(
      { latitude, longitude },
      { latitude: referenceCoordinates[1], longitude: referenceCoordinates[0] }
    );
    if (distanceMeters > GPS_MAX_DISTANCE_METERS) {
      throw new ConflictError(
        `Captured location is ${(distanceMeters / 1000).toFixed(1)}km from the delivery address — this seems implausible`,
        "GPS_IMPLAUSIBLE_LOCATION"
      );
    }
  }

  proof.gpsCoordinates = { type: "Point", coordinates: [longitude, latitude] };
  proof.gpsAccuracyMeters = accuracyMeters;
  proof.gpsCapturedAt = new Date();
  await proof.save();
  return getMyDeliveryDetail(user, orderId);
}

/**
 * The hard gate this whole feature exists for: a delivery cannot be
 * completed until OTP verification and GPS are present, plus photo/
 * signature — unless Business Settings has "Required delivery photo"/
 * "Required signature" switched off for this business (deliverySettings.
 * photoRequired/signatureRequired; OTP verification is always satisfied by
 * this point regardless of otpRequired, see markArrived/autoVerifyOtp
 * above, so it's still checked unconditionally here). GPS has no matching
 * toggle in this feature's settings and stays mandatory. The
 * `if (!proof.completedAt)` guard makes a partial-failure retry (proof
 * finalized but changeOrderStatus failed) safely idempotent — this
 * function's two writes were already sequential/non-transactional before
 * this change, so this doesn't add new transaction complexity.
 */
export async function completeDelivery(user, orderId, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  assertCurrentStatus(order, ORDER_STATUS.OTP_VERIFIED, "complete this delivery");
  const { deliverySettings } = await getBusinessConfig(tenantId);

  const proof = await loadOwnProof(tenantId, order);
  const missing = [];
  if (!proof.otp?.verifiedAt) missing.push("OTP verification");
  if (deliverySettings.photoRequired && !proof.photoStorageKey) {
    missing.push("delivery photo");
  }
  if (deliverySettings.signatureRequired && !proof.signatureStorageKey) {
    missing.push("customer signature");
  }
  if (!proof.gpsCoordinates?.coordinates?.length) missing.push("GPS location");
  if (missing.length > 0) {
    throw new ConflictError(
      `Cannot complete this delivery — missing: ${missing.join(", ")}`,
      "PROOF_INCOMPLETE"
    );
  }

  if (!proof.completedAt) {
    proof.completedAt = new Date();
    await proof.save();
    // Recorded before the status flip below — same "capture data, then flip
    // status" ordering this function already used for proof itself.
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTION.PROOF_OF_DELIVERY_SUBMITTED,
      entityType: AUDIT_ENTITY_TYPE.PROOF_OF_DELIVERY,
      entityId: proof._id,
      entityLabel: order.orderNumber,
      businessId: tenantId,
      newState: {
        otpVerified: true,
        photoCaptured: Boolean(proof.photoStorageKey),
        signatureCaptured: Boolean(proof.signatureStorageKey),
      },
      meta,
    });
  }

  await changeOrderStatus(
    user,
    orderId,
    {
      toStatus: ORDER_STATUS.DELIVERED,
      expectedStatus: ORDER_STATUS.OTP_VERIFIED,
      note: "Proof of delivery completed — OTP verified, signature captured, photo captured, GPS recorded",
    },
    meta
  );
  return getMyDeliveryDetail(user, orderId);
}

/**
 * Cash on Delivery collection. Only `collectedAmount` is accepted from the
 * request (validation/payment.validation.js's collectCodSchema) — the order
 * total/expected amount always comes from the existing Payment doc via
 * payment.service.js's recordCodCollection, never from this request, so
 * there is no code path through which a delivery executive can change the
 * order total while recording a collection.
 */
export async function collectCodPayment(user, orderId, { collectedAmount }, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);
  if (!COD_COLLECTABLE_STATUSES.includes(order.status)) {
    throw new ConflictError(
      `Cannot collect cash — this delivery is currently ${order.status}`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  await recordCodCollection(tenantId, order, {
    collectedAmount,
    collectedByUserId: user._id,
    actor: user,
    meta,
  });
  return getMyDeliveryDetail(user, orderId);
}

/**
 * A Delivery Executive reporting a failed delivery attempt — the other half
 * of this feature's "delivery failure" requirement (mandatory/optional
 * notes and evidence are already enforced by
 * deliveryExecution.validation.js's reportDeliveryFailureSchema before this
 * ever runs). Records the attempt document FIRST, then transitions the
 * order via changeOrderStatus (orderStateMachine.service.js — still the
 * only function allowed to write Order.status, architecture #8) — same
 * "capture data, then flip status" ordering completeDelivery already uses
 * for proof-of-delivery, so a failure partway through never leaves the
 * order's status changed with no attempt record to show for it.
 */
export async function reportDeliveryFailure(
  user,
  orderId,
  { reason, notes, evidenceImageDataUri, latitude, longitude, accuracyMeters },
  meta
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const staff = await loadOwnStaffProfile(user, tenantId);
  const order = await loadOwnOrder(tenantId, staff, orderId);

  if (!ATTEMPTABLE_STATUSES.includes(order.status)) {
    throw new ConflictError(
      `Cannot report a failed delivery — this delivery is currently ${order.status}`,
      "INVALID_STATUS_TRANSITION"
    );
  }
  const previousStatus = order.status;

  const delivery = await Delivery.findOne({
    _id: order.deliveryId,
    businessId: tenantId,
  });
  if (!delivery) {
    throw new NotFoundError("Delivery not found");
  }

  let evidencePhotoStorageKey;
  if (evidenceImageDataUri) {
    const { contentType, buffer } = decodeProofImage(
      evidenceImageDataUri,
      PHOTO_MAX_BYTES
    );
    const uploaded = await uploadProofAsset({
      tenantId,
      deliveryId: order.deliveryId,
      kind: "attempt",
      buffer,
      contentType,
    });
    evidencePhotoStorageKey = uploaded.storageKey;
  }

  let attempt;
  try {
    attempt = await DeliveryAttempt.create({
      businessId: tenantId,
      deliveryId: order.deliveryId,
      orderId: order._id,
      deliveryStaffId: staff._id,
      attemptNumber: delivery.attemptsCount + 1,
      reason,
      notes,
      attemptedAt: new Date(),
      location:
        latitude != null && longitude != null
          ? { type: "Point", coordinates: [longitude, latitude] }
          : undefined,
      locationAccuracyMeters: accuracyMeters ?? undefined,
      evidencePhotoStorageKey,
      previousStatus,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ConflictError(
        "A delivery attempt was already recorded just now — please refresh and try again",
        "DUPLICATE_ATTEMPT"
      );
    }
    throw error;
  }

  // Recorded before the status flip below — same "capture data, then flip
  // status" ordering this function already used for the attempt itself.
  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.DELIVERY_ATTEMPT_CREATED,
    entityType: AUDIT_ENTITY_TYPE.DELIVERY_ATTEMPT,
    entityId: attempt._id,
    entityLabel: order.orderNumber,
    businessId: tenantId,
    newState: { reason, notes: notes ?? null, attemptNumber: attempt.attemptNumber },
    meta,
  });

  await changeOrderStatus(
    user,
    orderId,
    {
      toStatus: ORDER_STATUS.DELIVERY_ATTEMPTED,
      expectedStatus: previousStatus,
      note: notes,
    },
    meta
  );

  return getMyDeliveryDetail(user, orderId);
}
