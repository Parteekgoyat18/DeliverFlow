import mongoose from "mongoose";
import { connectToDatabase, withOptionalTransaction } from "@/server/config/db";
import {
  Order,
  Customer,
  Delivery,
  Payment,
  DeliveryStaff,
  User,
  OrderStatusHistory,
  DeliveryAttempt,
  ProofOfDelivery,
  Counter,
} from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ConflictError, ValidationError } from "@/server/errors/AppError";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import {
  escapeRegex,
  buildPagination,
  buildDateRangeFilter,
  buildNumberRangeFilter,
  buildSortOption,
} from "@/server/utils/queryHelpers";
import { resolveCustomerIdsByText } from "@/server/services/searchResolvers";
import { PAYMENT_METHOD } from "@/server/constants/paymentMethod";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import { PHOTO_MAX_BYTES, SIGNATURE_MAX_BYTES } from "@/server/constants/proofOfDelivery";
import { decodeProofImage } from "@/server/utils/proofImage";
import { haversineDistanceMeters } from "@/server/utils/geo";
import {
  uploadProofAsset,
  getSignedProofAssetUrl,
} from "@/server/services/storage.service";
import { notifyOrderCreated } from "@/server/services/notification.service";
import { syncInvoiceStatusOnPayment } from "@/server/services/invoice.service";
import { getBusinessConfig } from "@/server/services/business.service";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

// Client-input sortBy is validated by a zod enum first (listOrdersQuerySchema)
// and re-checked against this allowlist as a second guard before it can ever
// reach a Mongoose `.sort()` call (queryHelpers.js's buildSortOption).
const ORDER_SORT_FIELDS = {
  createdAt: "createdAt",
  totalAmount: "totalAmount",
  orderNumber: "orderNumber",
};
const ORDER_DEFAULT_SORT = { createdAt: -1 };

function sanitizeAddress(address) {
  if (!address) return null;
  return {
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    state: address.state ?? null,
    postalCode: address.postalCode ?? null,
    landmark: address.landmark ?? null,
    latitude: address.geo?.coordinates?.[1] ?? null,
    longitude: address.geo?.coordinates?.[0] ?? null,
  };
}

function toAddressDoc(address) {
  return {
    line1: address.line1,
    line2: address.line2 || undefined,
    city: address.city,
    state: address.state || undefined,
    postalCode: address.postalCode || undefined,
    landmark: address.landmark || undefined,
    geo:
      address.latitude != null && address.longitude != null
        ? { type: "Point", coordinates: [address.longitude, address.latitude] }
        : undefined,
  };
}

function sanitizeOrderListItem(order, customer, payment, deliveryExecutiveName) {
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    customerId: String(order.customerId),
    customerName: customer?.name ?? "Unknown customer",
    customerPhone: customer?.phone ?? null,
    status: order.status,
    totalAmount: order.totalAmount,
    paymentMethod: payment?.method ?? null,
    paymentStatus: payment?.status ?? null,
    deliveryStaffId: order.deliveryStaffId ? String(order.deliveryStaffId) : null,
    deliveryExecutiveName: deliveryExecutiveName ?? null,
    createdAt: order.createdAt,
  };
}

/**
 * Loads an order scoped to the caller's tenant — a bad id or a real id
 * belonging to another business both resolve to 404 (mirrors
 * findTenantCustomer in customer.service.js).
 */
async function findTenantOrderDoc(tenantId, orderId) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new NotFoundError("Order not found");
  }
  const order = await Order.findOne({ _id: orderId, businessId: tenantId });
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  return order;
}

async function findTenantCustomerDoc(tenantId, customerId) {
  if (!mongoose.isValidObjectId(customerId)) {
    throw new NotFoundError("Customer not found");
  }
  const customer = await Customer.findOne({ _id: customerId, businessId: tenantId });
  if (!customer) {
    throw new NotFoundError("Customer not found");
  }
  return customer;
}

/**
 * Atomically reserves the next human-readable order number for this
 * business ("ORD-00001", …) via a per-business Counter document, avoiding
 * both a full collection scan for "max so far" and a create-then-retry
 * race under concurrent order creation. Prefix/padding come from the
 * business's Order Settings (Business Settings — Order numbering format),
 * defaulting to the app's original "ORD"/5-digit shape when unconfigured.
 */
async function nextOrderNumber(tenantId, { prefix, padding }, session) {
  const counter = await Counter.findOneAndUpdate(
    { businessId: tenantId, key: "orderNumber" },
    { $inc: { value: 1 } },
    { upsert: true, new: true, session }
  );
  return `${prefix}-${String(counter.value).padStart(padding, "0")}`;
}

/**
 * Creates the Order together with its 1:1 Delivery and Payment records in
 * one transaction (PROGRESS.md — Order requires deliveryId/paymentId from
 * the start), plus the initial OrderStatusHistory entry recording the order
 * as created. All three documents' ids are pre-generated so each can
 * reference the others without a two-phase create.
 */
export async function createOrder(user, input, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await findTenantCustomerDoc(tenantId, input.customerId);
  const {
    deliverySettings,
    orderSettings,
    address: businessAddress,
  } = await getBusinessConfig(tenantId);

  if (input.paymentMethod === PAYMENT_METHOD.COD && !deliverySettings.codEnabled) {
    throw new ValidationError("Cash on Delivery is not available for this business");
  }
  if (
    input.paymentMethod === PAYMENT_METHOD.ONLINE &&
    !deliverySettings.onlinePaymentEnabled
  ) {
    throw new ValidationError("Online payment is not available for this business");
  }

  // Omitted by the client means "use the business's configured default"
  // (order.validation.js's createOrderSchema deliberately has no
  // .default(0) so this distinction survives to here).
  const deliveryFee = input.deliveryFee ?? deliverySettings.deliveryFee;

  const businessCoordinates = businessAddress?.geo?.coordinates;
  const hasBusinessLocation =
    Array.isArray(businessCoordinates) && businessCoordinates.length === 2;
  if (
    deliverySettings.maxDeliveryDistanceKm != null &&
    hasBusinessLocation &&
    input.deliveryAddress.latitude != null &&
    input.deliveryAddress.longitude != null
  ) {
    const distanceKm =
      haversineDistanceMeters(
        { latitude: businessCoordinates[1], longitude: businessCoordinates[0] },
        {
          latitude: input.deliveryAddress.latitude,
          longitude: input.deliveryAddress.longitude,
        }
      ) / 1000;
    if (distanceKm > deliverySettings.maxDeliveryDistanceKm) {
      throw new ValidationError(
        `Delivery address is ${distanceKm.toFixed(1)}km away, beyond this business's ${deliverySettings.maxDeliveryDistanceKm}km delivery range`
      );
    }
  }

  const subtotal = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  // Same "omitted means the safe default" fallback as deliveryFee above —
  // aiCreateOrderInputSchema deliberately omits discount entirely (its own
  // comment promises callers "a zero discount"), so this must not assume
  // it's always present the way createOrderSchema's human-facing route does.
  const totalAmount = Math.max(0, subtotal + deliveryFee - (input.discount ?? 0));

  if (totalAmount < orderSettings.minOrderAmount) {
    throw new ValidationError(
      `Order total must be at least ${orderSettings.minOrderAmount} (this business's configured minimum)`
    );
  }

  const orderId = new mongoose.Types.ObjectId();
  const deliveryId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  // Hoisted out of the transaction closure below so it's still readable
  // afterward, for notifyOrderCreated's message.
  let orderNumber;

  await withOptionalTransaction(async (session) => {
    orderNumber = await nextOrderNumber(
      tenantId,
      {
        prefix: orderSettings.orderNumberPrefix,
        padding: orderSettings.orderNumberPadding,
      },
      session
    );

    try {
      await Delivery.create(
        [
          {
            _id: deliveryId,
            businessId: tenantId,
            orderId,
            status: ORDER_STATUS.PENDING,
          },
        ],
        { session }
      );
      await Payment.create(
        [
          {
            _id: paymentId,
            businessId: tenantId,
            orderId,
            customerId: customer._id,
            method: input.paymentMethod,
            status: PAYMENT_STATUS.PENDING,
            amount: totalAmount,
          },
        ],
        { session }
      );
      await Order.create(
        [
          {
            _id: orderId,
            businessId: tenantId,
            orderNumber,
            customerId: customer._id,
            deliveryId,
            paymentId,
            items: input.items,
            subtotal,
            deliveryFee,
            discount: input.discount,
            totalAmount,
            status: ORDER_STATUS.PENDING,
            deliveryAddress: toAddressDoc(input.deliveryAddress),
            notes: input.notes,
          },
        ],
        { session }
      );
      await OrderStatusHistory.create(
        [
          {
            businessId: tenantId,
            orderId,
            fromStatus: null,
            toStatus: ORDER_STATUS.PENDING,
            changedBy: user._id,
            note: "Order created",
          },
        ],
        { session }
      );
      await recordAuditEvent({
        actor: user,
        action: AUDIT_ACTION.ORDER_CREATED,
        entityType: AUDIT_ENTITY_TYPE.ORDER,
        entityId: orderId,
        entityLabel: orderNumber,
        businessId: tenantId,
        newState: {
          orderNumber,
          totalAmount,
          customerId: String(customer._id),
          paymentMethod: input.paymentMethod,
        },
        meta,
        session,
      });
    } catch (error) {
      // No transaction available (standalone Mongo) — clean up manually so
      // a failed create doesn't leave orphaned Delivery/Payment/Order docs
      // behind. Safe even for docs that never got created (deleteOne is a
      // no-op when nothing matches).
      if (!session) {
        await Promise.all([
          Delivery.deleteOne({ _id: deliveryId, businessId: tenantId }),
          Payment.deleteOne({ _id: paymentId, businessId: tenantId }),
          Order.deleteOne({ _id: orderId, businessId: tenantId }),
        ]);
      }
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("Could not generate a unique order number, please retry");
      }
      throw error;
    }
  });

  await notifyOrderCreated({
    tenantId,
    order: { _id: orderId, orderNumber },
    customer,
    actorUserId: user._id,
  });

  return getOrder(user, String(orderId));
}

export async function listOrders(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = { businessId: tenantId };

  if (query.status !== "ALL") filter.status = query.status;
  if (query.deliveryStaffId) filter.deliveryStaffId = query.deliveryStaffId;

  const dateFilter = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (dateFilter) filter.createdAt = dateFilter;

  const amountFilter = buildNumberRangeFilter(query.amountMin, query.amountMax);
  if (amountFilter) filter.totalAmount = amountFilter;

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    const customerIds = await resolveCustomerIdsByText(tenantId, query.search);
    filter.$or = [{ orderNumber: pattern }, { customerId: { $in: customerIds } }];
  }

  if (query.paymentStatus !== "ALL") {
    const payments = await Payment.find({
      businessId: tenantId,
      status: query.paymentStatus,
    }).select("orderId");
    filter._id = { $in: payments.map((p) => p.orderId) };
  }

  const skip = (query.page - 1) * query.limit;
  const sort = buildSortOption(query.sortBy, query.sortOrder, ORDER_SORT_FIELDS, ORDER_DEFAULT_SORT);
  const [orders, total] = await Promise.all([
    Order.find(filter).sort(sort).skip(skip).limit(query.limit),
    Order.countDocuments(filter),
  ]);

  const orderIds = orders.map((order) => order._id);
  const customerIds = [...new Set(orders.map((order) => String(order.customerId)))];
  const deliveryStaffIds = [
    ...new Set(orders.filter((o) => o.deliveryStaffId).map((o) => String(o.deliveryStaffId))),
  ];

  const [customers, payments, deliveryStaff] = await Promise.all([
    customerIds.length
      ? Customer.find({ businessId: tenantId, _id: { $in: customerIds } })
      : [],
    orderIds.length
      ? Payment.find({ businessId: tenantId, orderId: { $in: orderIds } })
      : [],
    deliveryStaffIds.length
      ? DeliveryStaff.find({ businessId: tenantId, _id: { $in: deliveryStaffIds } }).populate(
          "userId"
        )
      : [],
  ]);
  const customerMap = new Map(customers.map((c) => [String(c._id), c]));
  const paymentMap = new Map(payments.map((p) => [String(p.orderId), p]));
  const deliveryStaffNameMap = new Map(
    deliveryStaff.filter((s) => s.userId).map((s) => [String(s._id), s.userId.name])
  );

  return {
    orders: orders.map((order) =>
      sanitizeOrderListItem(
        order,
        customerMap.get(String(order.customerId)),
        paymentMap.get(String(order._id)),
        order.deliveryStaffId ? deliveryStaffNameMap.get(String(order.deliveryStaffId)) : null
      )
    ),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Full order detail — customer, address, items/amounts, payment, assigned
 * delivery executive (always null until the assignment feature exists),
 * delivery timestamps, attempts, proof of delivery (null until Phase 2),
 * and the full status-change audit trail with each entry's actor name
 * resolved. No aggregation/populate against tenant-scoped collections
 * (Customer, DeliveryStaff) — plain tenant-scoped queries throughout, same
 * preference established in customer.service.js / deliveryStaff.service.js.
 */
export async function getOrder(user, orderId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);

  const [customer, delivery, payment, history, attempts, proof] = await Promise.all([
    Customer.findOne({ _id: order.customerId, businessId: tenantId }),
    Delivery.findOne({ _id: order.deliveryId, businessId: tenantId }),
    Payment.findOne({ _id: order.paymentId, businessId: tenantId }),
    OrderStatusHistory.find({ businessId: tenantId, orderId: order._id }).sort({
      createdAt: 1,
    }),
    DeliveryAttempt.find({ businessId: tenantId, orderId: order._id }).sort({
      attemptNumber: 1,
    }),
    ProofOfDelivery.findOne({ businessId: tenantId, orderId: order._id }),
  ]);

  // Each attempt records its own deliveryStaffId (not necessarily the
  // order's *current* executive — a reassignment between attempts means an
  // earlier attempt was made by someone else), so this is resolved
  // separately from the order's current `assignedStaffId` rather than
  // reusing it. Both id lists (and changedByIds below) are derivable purely
  // from data already fetched above, so all three follow-up lookups run as
  // one batch instead of three sequential round trips.
  const attemptStaffIds = [
    ...new Set(attempts.map((attempt) => String(attempt.deliveryStaffId))),
  ];
  const changedByIds = [
    ...new Set([
      ...history.map((h) => String(h.changedBy)),
      ...(proof?.corrections ?? []).map((c) => String(c.correctedBy)),
      ...(payment?.cod?.collectedBy ? [String(payment.cod.collectedBy)] : []),
    ]),
  ];

  const [assignedStaff, attemptStaff, changedByUsers] = await Promise.all([
    delivery?.assignedStaffId
      ? DeliveryStaff.findOne({
          _id: delivery.assignedStaffId,
          businessId: tenantId,
        }).populate("userId")
      : Promise.resolve(null),
    attemptStaffIds.length
      ? DeliveryStaff.find({
          businessId: tenantId,
          _id: { $in: attemptStaffIds },
        }).populate("userId")
      : Promise.resolve([]),
    changedByIds.length
      ? User.find({ _id: { $in: changedByIds } }).select("name")
      : Promise.resolve([]),
  ]);

  let deliveryStaff = null;
  if (assignedStaff?.userId) {
    deliveryStaff = {
      id: String(assignedStaff._id),
      name: assignedStaff.userId.name,
      phone: assignedStaff.userId.phone ?? null,
    };
  }

  const attemptStaffMap = new Map(
    attemptStaff.map((staff) => [String(staff._id), staff.userId?.name ?? "Unknown"])
  );
  const changedByMap = new Map(changedByUsers.map((u) => [String(u._id), u.name]));

  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status,
    customer: customer
      ? {
          id: String(customer._id),
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? null,
        }
      : null,
    deliveryAddress: sanitizeAddress(order.deliveryAddress),
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.quantity * item.unitPrice,
      notes: item.notes ?? null,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    totalAmount: order.totalAmount,
    payment: payment
      ? {
          method: payment.method,
          status: payment.status,
          amount: payment.amount,
          currency: payment.currency,
          paidAt: payment.paidAt ?? null,
          gateway: payment.gateway ?? null,
          gatewayTransactionId: payment.gatewayTransactionId ?? null,
          cod: payment.cod
            ? {
                expectedAmount: payment.cod.expectedAmount,
                collectedAmount: payment.cod.collectedAmount ?? null,
                collectedByName: payment.cod.collectedBy
                  ? (changedByMap.get(String(payment.cod.collectedBy)) ?? "Unknown")
                  : null,
                collectedAt: payment.cod.collectedAt ?? null,
              }
            : null,
          online: payment.online
            ? {
                gatewayOrderId: payment.online.gatewayOrderId ?? null,
                initiatedAt: payment.online.initiatedAt ?? null,
                verifiedAt: payment.online.verifiedAt ?? null,
                cancelledAt: payment.online.cancelledAt ?? null,
                failureReason: payment.online.failureReason ?? null,
                failureCode: payment.online.failureCode ?? null,
              }
            : null,
          transactions: (payment.transactions ?? []).map((t) => ({
            type: t.type,
            source: t.source,
            gatewayPaymentId: t.gatewayPaymentId ?? null,
            amount: t.amount ?? null,
            note: t.note ?? null,
            createdAt: t.createdAt,
          })),
        }
      : null,
    deliveryStaff,
    delivery: delivery
      ? {
          status: delivery.status,
          assignedAt: delivery.assignedAt ?? null,
          outForDeliveryAt: delivery.outForDeliveryAt ?? null,
          arrivedAt: delivery.arrivedAt ?? null,
          deliveredAt: delivery.deliveredAt ?? null,
          cancelledAt: delivery.cancelledAt ?? null,
          attemptsCount: delivery.attemptsCount,
          scheduledRetryAt: delivery.scheduledRetryAt ?? null,
        }
      : null,
    deliveryAttempts: attempts.map((attempt) => ({
      attemptNumber: attempt.attemptNumber,
      reason: attempt.reason,
      notes: attempt.notes ?? null,
      attemptedAt: attempt.attemptedAt,
      previousStatus: attempt.previousStatus ?? null,
      deliveryExecutiveName:
        attemptStaffMap.get(String(attempt.deliveryStaffId)) ?? "Unknown",
      location: attempt.location?.coordinates?.length
        ? {
            latitude: attempt.location.coordinates[1],
            longitude: attempt.location.coordinates[0],
            accuracyMeters: attempt.locationAccuracyMeters ?? null,
          }
        : null,
      evidencePhotoUrl: attempt.evidencePhotoStorageKey
        ? getSignedProofAssetUrl(attempt.evidencePhotoStorageKey)
        : null,
    })),
    proofOfDelivery: proof
      ? {
          otpVerifiedAt: proof.otp?.verifiedAt ?? null,
          // Storage keys are opaque and never exposed — URLs are signed,
          // short-lived, and generated fresh on every read
          // (storage.service.js), never persisted or cached.
          photoUrl: proof.photoStorageKey
            ? getSignedProofAssetUrl(proof.photoStorageKey)
            : null,
          signatureUrl: proof.signatureStorageKey
            ? getSignedProofAssetUrl(proof.signatureStorageKey)
            : null,
          photoCapturedAt: proof.photoCapturedAt ?? null,
          signatureCapturedAt: proof.signatureCapturedAt ?? null,
          gps: proof.gpsCoordinates?.coordinates?.length
            ? {
                latitude: proof.gpsCoordinates.coordinates[1],
                longitude: proof.gpsCoordinates.coordinates[0],
                accuracyMeters: proof.gpsAccuracyMeters ?? null,
                capturedAt: proof.gpsCapturedAt ?? null,
              }
            : null,
          completedAt: proof.completedAt ?? null,
          corrections: (proof.corrections ?? []).map((correction) => ({
            field: correction.field,
            reason: correction.reason,
            correctedAt: correction.correctedAt,
            correctedBy: changedByMap.get(String(correction.correctedBy)) ?? "Unknown",
          })),
        }
      : null,
    statusHistory: history.map((entry) => ({
      previousStatus: entry.fromStatus,
      newStatus: entry.toStatus,
      changedBy: changedByMap.get(String(entry.changedBy)) ?? "Unknown",
      note: entry.note ?? null,
      timestamp: entry.createdAt,
    })),
    notes: order.notes ?? null,
    cancelReason: order.cancelReason ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/**
 * Payment status is tracked separately from the delivery-status state
 * machine (COD is often collected independently of delivery completion,
 * refunds can happen well after cancellation) — any status is reachable
 * directly, there's no transition graph for it like ORDER_STATUS_TRANSITIONS.
 */
export async function updateOrderPaymentStatus(user, orderId, status, meta) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);
  const payment = await Payment.findOne({ _id: order.paymentId, businessId: tenantId });
  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  const previousStatus = payment.status;

  payment.status = status;
  if (status === PAYMENT_STATUS.PAID) {
    payment.paidAt = new Date();
  }
  await payment.save();
  await syncInvoiceStatusOnPayment(tenantId, order._id, payment.status);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.PAYMENT_STATUS_CHANGED,
    entityType: AUDIT_ENTITY_TYPE.PAYMENT,
    entityId: payment._id,
    entityLabel: order.orderNumber,
    businessId: tenantId,
    previousState: { status: previousStatus },
    newState: { status: payment.status },
    meta,
  });

  return getOrder(user, orderId);
}

/**
 * The authorized administrative correction process (Business Owner/Manager
 * only, per the tenant-admin role pairing used everywhere else in this
 * codebase — no precedent anywhere for an Owner-only gate). Proof fields
 * are immutable through the executive-facing capture endpoints once
 * completedAt is set (deliveryExecution.service.js's assertProofMutable) —
 * this is the only other way they can change, and only with a recorded
 * reason, appended to an audit trail rather than silently overwritten.
 * Deliberately only usable *after* completion — before that, the
 * executive's own capture flow is still open and this isn't needed.
 */
export async function correctProofOfDelivery(user, orderId, input) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);
  const proof = await ProofOfDelivery.findOne({
    businessId: tenantId,
    orderId: order._id,
  });
  if (!proof) {
    throw new NotFoundError("Proof of delivery not found");
  }
  if (!proof.completedAt) {
    throw new ConflictError(
      "Corrections are only available after delivery is completed — the executive can still update proof normally until then",
      "PROOF_NOT_COMPLETED"
    );
  }

  let previousValue;
  let newValue;
  if (input.field === "gpsCoordinates") {
    previousValue = proof.gpsCoordinates ?? null;
    newValue = { type: "Point", coordinates: [input.longitude, input.latitude] };
    proof.gpsCoordinates = newValue;
  } else {
    const kind = input.field === "photoStorageKey" ? "photo" : "signature";
    const maxBytes = kind === "photo" ? PHOTO_MAX_BYTES : SIGNATURE_MAX_BYTES;
    const { contentType, buffer } = decodeProofImage(input.imageDataUri, maxBytes);
    previousValue = proof[input.field] ?? null;
    const { storageKey } = await uploadProofAsset({
      tenantId,
      deliveryId: proof.deliveryId,
      kind,
      buffer,
      contentType,
    });
    newValue = storageKey;
    proof[input.field] = storageKey;
  }

  proof.corrections.push({
    correctedBy: user._id,
    correctedAt: new Date(),
    field: input.field,
    reason: input.reason,
    previousValue,
    newValue,
  });
  await proof.save();

  return getOrder(user, orderId);
}
