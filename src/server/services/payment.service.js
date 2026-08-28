import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Order, Payment, Customer } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError, ConflictError, ValidationError } from "@/server/errors/AppError";
import { PAYMENT_METHOD } from "@/server/constants/paymentMethod";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import {
  PAYMENT_TRANSACTION_TYPE,
  PAYMENT_TRANSACTION_SOURCE,
} from "@/server/constants/paymentTransaction";
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  getRazorpayPublicKeyId,
} from "@/server/utils/razorpay";
import { getOrder } from "@/server/services/order.service";
import {
  notifyPaymentReceived,
  notifyPaymentFailed,
} from "@/server/services/notification.service";
import { syncInvoiceStatusOnPayment } from "@/server/services/invoice.service";
import {
  AUDIT_ACTION,
  AUDIT_ENTITY_TYPE,
  AUDIT_SYSTEM_ACTOR_ROLE,
} from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";
import {
  escapeRegex,
  buildPagination,
  buildDateRangeFilter,
  buildNumberRangeFilter,
  buildSortOption,
} from "@/server/utils/queryHelpers";
import {
  resolveCustomerIdsByText,
  resolveOrderIdsByNumber,
} from "@/server/services/searchResolvers";

const GATEWAY_NAME = "RAZORPAY";
// Client-input sortBy is validated by a zod enum first (listPaymentsQuerySchema)
// and re-checked against this allowlist as a second guard.
const PAYMENT_SORT_FIELDS = { createdAt: "createdAt", amount: "amount", paidAt: "paidAt" };
const PAYMENT_DEFAULT_SORT = { createdAt: -1 };
// A checkout is only meaningfully "captured"/usable at this point — Razorpay
// also has an `authorized` state for payments awaiting manual capture, which
// can't occur here since createRazorpayOrder always sets payment_capture: 1,
// but checked defensively rather than assuming.
const SUCCESSFUL_GATEWAY_STATUSES = ["captured", "authorized"];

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

async function findOnlinePayment(tenantId, order) {
  const payment = await Payment.findOne({ _id: order.paymentId, businessId: tenantId });
  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  if (payment.method !== PAYMENT_METHOD.ONLINE) {
    throw new ConflictError(
      "This order is not set up for online payment",
      "NOT_ONLINE_PAYMENT"
    );
  }
  return payment;
}

/**
 * Payment initiation. Reuses an existing gateway order if one was already
 * created and the payment is still unpaid (a page refresh or a second click
 * shouldn't mint a fresh Razorpay order every time — Razorpay orders already
 * support multiple payment attempts against the same order id). Returns only
 * what Razorpay's Checkout.js needs client-side — the public key id and the
 * gateway order id, never anything secret.
 */
export async function initiateOnlinePayment(user, orderId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);
  const payment = await findOnlinePayment(tenantId, order);

  if (payment.status === PAYMENT_STATUS.PAID) {
    throw new ConflictError("This order is already paid", "ALREADY_PAID");
  }

  if (!payment.online?.gatewayOrderId) {
    const gatewayOrder = await createRazorpayOrder({
      amount: payment.amount,
      currency: payment.currency,
      receipt: order.orderNumber,
      // Embedded so the webhook handler — which has no session/JWT, only
      // whatever Razorpay echoes back — can reconstruct a properly
      // tenant-scoped query instead of ever searching Payment without a
      // businessId filter (the tenantScope plugin refuses that outright).
      notes: {
        businessId: String(tenantId),
        orderId: String(order._id),
        paymentId: String(payment._id),
      },
    });

    payment.gateway = GATEWAY_NAME;
    payment.online = {
      ...(payment.online ?? {}),
      gatewayOrderId: gatewayOrder.id,
      initiatedAt: new Date(),
    };
    payment.transactions.push({
      type: PAYMENT_TRANSACTION_TYPE.INITIATED,
      source: PAYMENT_TRANSACTION_SOURCE.SYSTEM,
      gatewayOrderId: gatewayOrder.id,
      amount: payment.amount,
      note: "Gateway order created",
    });
    await payment.save();
  }

  return {
    keyId: getRazorpayPublicKeyId(),
    gatewayOrderId: payment.online.gatewayOrderId,
    amount: payment.amount,
    currency: payment.currency,
    orderNumber: order.orderNumber,
  };
}

/**
 * The backend verification step — the only place besides the webhook
 * handler that is allowed to mark an online Payment PAID. Two independent
 * checks, not one: (1) the checkout signature can only have been produced by
 * Razorpay's servers (see utils/razorpay.js), and (2) a live follow-up call
 * to Razorpay's Payments API confirms the payment actually settled
 * (`captured`) for the expected amount against the expected gateway order —
 * a valid signature alone proves authenticity of the callback, not that the
 * amount wasn't somehow altered upstream of it.
 */
export async function verifyOnlinePayment(
  user,
  orderId,
  { gatewayOrderId, gatewayPaymentId, signature },
  meta
) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);
  const payment = await findOnlinePayment(tenantId, order);
  const previousStatus = payment.status;

  if (payment.status === PAYMENT_STATUS.PAID) {
    // Idempotent: the webhook may have already settled this payment before
    // the client's own verify call landed — not an error, just a no-op.
    return getOrder(user, orderId);
  }

  if (
    !payment.online?.gatewayOrderId ||
    payment.online.gatewayOrderId !== gatewayOrderId
  ) {
    throw new ConflictError(
      "This payment session does not match the current order",
      "PAYMENT_SESSION_MISMATCH"
    );
  }

  const isValidSignature = verifyCheckoutSignature({
    gatewayOrderId,
    gatewayPaymentId,
    signature,
  });
  if (!isValidSignature) {
    payment.transactions.push({
      type: PAYMENT_TRANSACTION_TYPE.FAILED,
      source: PAYMENT_TRANSACTION_SOURCE.CLIENT,
      gatewayOrderId,
      gatewayPaymentId,
      note: "Checkout signature verification failed",
    });
    await payment.save();
    throw new ConflictError("Payment verification failed", "PAYMENT_SIGNATURE_INVALID");
  }

  const gatewayPayment = await fetchRazorpayPayment(gatewayPaymentId);
  if (gatewayPayment.order_id !== gatewayOrderId) {
    throw new ConflictError(
      "Payment/order mismatch reported by the gateway",
      "PAYMENT_MISMATCH"
    );
  }
  if (!SUCCESSFUL_GATEWAY_STATUSES.includes(gatewayPayment.status)) {
    payment.transactions.push({
      type: PAYMENT_TRANSACTION_TYPE.FAILED,
      source: PAYMENT_TRANSACTION_SOURCE.CLIENT,
      gatewayOrderId,
      gatewayPaymentId,
      note: `Gateway reports status "${gatewayPayment.status}", not captured`,
    });
    await payment.save();
    throw new ConflictError(
      `Payment was not completed (gateway status: ${gatewayPayment.status})`,
      "PAYMENT_NOT_CAPTURED"
    );
  }
  const expectedPaise = Math.round(payment.amount * 100);
  if (gatewayPayment.amount !== expectedPaise) {
    throw new ConflictError(
      "The paid amount does not match this order's total",
      "PAYMENT_AMOUNT_MISMATCH"
    );
  }

  payment.status = PAYMENT_STATUS.PAID;
  payment.paidAt = new Date();
  payment.gateway = GATEWAY_NAME;
  payment.gatewayTransactionId = gatewayPaymentId;
  payment.online.verifiedAt = new Date();
  payment.transactions.push({
    type: PAYMENT_TRANSACTION_TYPE.VERIFIED,
    source: PAYMENT_TRANSACTION_SOURCE.CLIENT,
    gatewayOrderId,
    gatewayPaymentId,
    amount: payment.amount,
    note: "Verified via checkout signature + gateway confirmation",
  });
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

  await notifyPaymentReceived({
    tenantId,
    order,
    amount: payment.amount,
    actorUserId: user._id,
  });

  return getOrder(user, orderId);
}

/**
 * Records a client-observed cancellation (the shopper closed the Checkout
 * modal without paying). Deliberately never changes `status` — the customer
 * can still retry against the same gatewayOrderId, and the authoritative
 * outcome (if any) will still arrive via the webhook. This exists purely so
 * "cancelled" shows up in the audit trail instead of just silently vanishing.
 */
export async function cancelOnlinePayment(user, orderId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const order = await findTenantOrderDoc(tenantId, orderId);
  const payment = await findOnlinePayment(tenantId, order);

  if (payment.status === PAYMENT_STATUS.PAID) {
    return getOrder(user, orderId);
  }

  payment.online = { ...(payment.online ?? {}), cancelledAt: new Date() };
  payment.transactions.push({
    type: PAYMENT_TRANSACTION_TYPE.CANCELLED,
    source: PAYMENT_TRANSACTION_SOURCE.CLIENT,
    gatewayOrderId: payment.online.gatewayOrderId,
    note: "Checkout dismissed before completing payment",
  });
  await payment.save();

  return getOrder(user, orderId);
}

/**
 * Records the delivery executive's cash collection. Takes the caller-scoped
 * `order` doc and only ever accepts `collectedAmount` from it — `amount`
 * (the order total) always comes from the existing Payment doc, so there is
 * no code path through which a delivery executive's request can influence
 * the order total (the task's explicit hard requirement). Called from
 * deliveryExecution.service.js, which owns the "is this my assigned
 * delivery, and is it in a collectable status" gate.
 */
export async function recordCodCollection(
  tenantId,
  order,
  { collectedAmount, collectedByUserId, actor, meta }
) {
  await connectToDatabase();
  const payment = await Payment.findOne({ _id: order.paymentId, businessId: tenantId });
  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  if (payment.method !== PAYMENT_METHOD.COD) {
    throw new ConflictError("This order is not Cash on Delivery", "NOT_COD_PAYMENT");
  }
  if (payment.status === PAYMENT_STATUS.PAID) {
    throw new ConflictError(
      "Cash has already been collected for this order",
      "ALREADY_COLLECTED"
    );
  }

  const now = new Date();
  payment.status = PAYMENT_STATUS.PAID;
  payment.paidAt = now;
  payment.cod = {
    expectedAmount: payment.amount,
    collectedAmount,
    collectedBy: collectedByUserId,
    collectedAt: now,
  };
  payment.transactions.push({
    type: PAYMENT_TRANSACTION_TYPE.COD_COLLECTED,
    source: PAYMENT_TRANSACTION_SOURCE.CLIENT,
    amount: collectedAmount,
    note:
      collectedAmount === payment.amount
        ? "Exact amount collected"
        : `Collected ${collectedAmount} against an expected ${payment.amount}`,
  });
  await payment.save();
  await syncInvoiceStatusOnPayment(tenantId, order._id, payment.status);

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTION.COD_COLLECTED,
    entityType: AUDIT_ENTITY_TYPE.PAYMENT,
    entityId: payment._id,
    entityLabel: order.orderNumber,
    businessId: tenantId,
    newState: { collectedAmount, expectedAmount: payment.cod.expectedAmount },
    meta,
  });

  await notifyPaymentReceived({
    tenantId,
    order,
    amount: collectedAmount,
    actorUserId: collectedByUserId,
  });

  return payment;
}

/**
 * Razorpay webhook handler — the authoritative source of truth for online
 * payment outcomes, since it's the one path that doesn't depend on the
 * customer's browser staying open/online after paying. Verifies the raw-body
 * HMAC signature first (before any JSON parsing — see utils/razorpay.js),
 * then applies the event atomically and idempotently:
 *
 *  - Tenant scoping comes from `notes.businessId`/`notes.paymentId`, set by
 *    us at order-creation time (initiateOnlinePayment) — never from
 *    anything an external caller could freely choose — so the tenantScope
 *    plugin's businessId-filter requirement is satisfied honestly rather
 *    than bypassed.
 *  - Duplicate delivery (Razorpay retries webhooks until it gets a 2xx) is
 *    handled with a single atomic `findOneAndUpdate` conditioned on
 *    `transactions.eventId` not already present — a second delivery of the
 *    same event matches no document and is a safe no-op, including under
 *    concurrent delivery (no read-then-write race).
 *  - `payment.failed` additionally requires `status != PAID`, so a
 *    late/reordered failure webhook can never downgrade an already-settled
 *    payment.
 */
export async function handleRazorpayWebhook(rawBody, signatureHeader) {
  const isValid = verifyWebhookSignature(rawBody, signatureHeader);
  if (!isValid) {
    throw new ValidationError("Invalid webhook signature");
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new ValidationError("Malformed webhook payload");
  }

  const eventType = event.event;
  const paymentEntity = event.payload?.payment?.entity;
  if (!paymentEntity?.id || !paymentEntity?.order_id) {
    return { handled: false, reason: "No payment entity in payload" };
  }

  const orderEntity = event.payload?.order?.entity;
  const notes = orderEntity?.notes ?? paymentEntity?.notes ?? {};
  const { businessId, paymentId } = notes;
  if (
    !businessId ||
    !paymentId ||
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(paymentId)
  ) {
    return { handled: false, reason: "Missing tenant linkage in gateway notes" };
  }

  await connectToDatabase();

  // Razorpay's payload doesn't carry a guaranteed top-level delivery id
  // across all event/API versions, so the dedupe key is the (event type,
  // payment id) pair — a given payment can only genuinely captured/fail
  // once, so this pair is naturally unique per real occurrence.
  const eventId = `${eventType}:${paymentEntity.id}`;

  const transactionEntry = {
    type:
      eventType === "payment.captured"
        ? PAYMENT_TRANSACTION_TYPE.VERIFIED
        : eventType === "payment.failed"
          ? PAYMENT_TRANSACTION_TYPE.FAILED
          : PAYMENT_TRANSACTION_TYPE.WEBHOOK_RECEIVED,
    source: PAYMENT_TRANSACTION_SOURCE.WEBHOOK,
    gatewayOrderId: paymentEntity.order_id,
    gatewayPaymentId: paymentEntity.id,
    eventId,
    amount:
      typeof paymentEntity.amount === "number" ? paymentEntity.amount / 100 : undefined,
    note: eventType,
  };

  const dedupeFilter = {
    _id: paymentId,
    businessId,
    "online.gatewayOrderId": paymentEntity.order_id,
    "transactions.eventId": { $ne: eventId },
  };

  if (eventType === "payment.captured") {
    // Read before write so a captured event that arrives *after* the client
    // already settled this payment via verifyOnlinePayment (a real,
    // documented race — see that function's own idempotent early-return)
    // doesn't fire a second "payment received" notification for the same
    // real-world payment. The transaction-log append below still happens
    // either way (an independent webhook confirmation is worth recording).
    const beforeUpdate = await Payment.findOne({ _id: paymentId, businessId }).select(
      "status"
    );
    const wasAlreadyPaid = beforeUpdate?.status === PAYMENT_STATUS.PAID;

    const result = await Payment.findOneAndUpdate(
      dedupeFilter,
      {
        $push: { transactions: transactionEntry },
        $set: {
          status: PAYMENT_STATUS.PAID,
          paidAt: new Date(),
          gateway: GATEWAY_NAME,
          gatewayTransactionId: paymentEntity.id,
          "online.verifiedAt": new Date(),
        },
      },
      { new: true }
    );

    if (result && !wasAlreadyPaid) {
      await syncInvoiceStatusOnPayment(businessId, result.orderId, result.status);
      const relatedOrder = await Order.findOne({ _id: result.orderId, businessId });
      if (relatedOrder) {
        await notifyPaymentReceived({
          tenantId: businessId,
          order: relatedOrder,
          amount: result.amount,
        });
      }
      // No human actor for a webhook delivery — best-effort, same
      // never-throw posture as syncInvoiceStatusOnPayment just above: a
      // logging hiccup must never turn an already-processed, already-2xx'd
      // webhook into a Razorpay retry.
      await recordAuditEvent({
        actor: { name: "Razorpay Webhook", role: AUDIT_SYSTEM_ACTOR_ROLE },
        action: AUDIT_ACTION.PAYMENT_STATUS_CHANGED,
        entityType: AUDIT_ENTITY_TYPE.PAYMENT,
        entityId: result._id,
        entityLabel: relatedOrder?.orderNumber ?? null,
        businessId,
        previousState: { status: PAYMENT_STATUS.PENDING },
        newState: { status: result.status },
        metadata: { source: "razorpay_webhook", eventType },
      }).catch((error) => {
        console.error("[payment.service] webhook recordAuditEvent failed", error);
      });
    }

    return { handled: Boolean(result) };
  }

  if (eventType === "payment.failed") {
    const result = await Payment.findOneAndUpdate(
      { ...dedupeFilter, status: { $ne: PAYMENT_STATUS.PAID } },
      {
        $push: { transactions: transactionEntry },
        $set: {
          status: PAYMENT_STATUS.FAILED,
          "online.failureReason": paymentEntity.error_description ?? null,
          "online.failureCode": paymentEntity.error_code ?? null,
        },
      },
      { new: true }
    );

    if (result) {
      const relatedOrder = await Order.findOne({ _id: result.orderId, businessId });
      if (relatedOrder) {
        await notifyPaymentFailed({ tenantId: businessId, order: relatedOrder });
      }
      await recordAuditEvent({
        actor: { name: "Razorpay Webhook", role: AUDIT_SYSTEM_ACTOR_ROLE },
        action: AUDIT_ACTION.PAYMENT_STATUS_CHANGED,
        entityType: AUDIT_ENTITY_TYPE.PAYMENT,
        entityId: result._id,
        entityLabel: relatedOrder?.orderNumber ?? null,
        businessId,
        newState: { status: result.status },
        metadata: { source: "razorpay_webhook", eventType },
      }).catch((error) => {
        console.error("[payment.service] webhook recordAuditEvent failed", error);
      });
    }

    return { handled: Boolean(result) };
  }

  // Other event types (order.paid, payment.authorized, refund.*, …) — log
  // only, no state change; kept for a complete audit trail without
  // hardcoding every event Razorpay might ever send.
  const result = await Payment.findOneAndUpdate(
    dedupeFilter,
    { $push: { transactions: transactionEntry } },
    { new: true }
  );
  return { handled: Boolean(result) };
}

function sanitizePaymentListItem(payment, order, customer) {
  return {
    id: String(payment._id),
    orderId: String(payment.orderId),
    orderNumber: order?.orderNumber ?? null,
    customerName: customer?.name ?? "Unknown customer",
    method: payment.method,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    paidAt: payment.paidAt ?? null,
    collectedAmount: payment.cod?.collectedAmount ?? null,
    gatewayTransactionId: payment.gatewayTransactionId ?? null,
    createdAt: payment.createdAt,
  };
}

/**
 * Filter-building shared by listPayments and getPaymentsSummary, so the
 * summary tiles always reflect exactly the same search/method/status/date/
 * amount filters as the list beneath them, with no risk of the two drifting
 * apart. Returns a filter with `businessId` as the plain tenantId string —
 * correct as-is for `.find()`/`.countDocuments()` (auto-cast), but callers
 * using `.aggregate()` must re-cast it to an ObjectId first (aggregate does
 * not auto-cast — see getPaymentsSummary below).
 */
async function buildPaymentFilter(tenantId, query) {
  const filter = { businessId: tenantId };
  if (query.method !== "ALL") filter.method = query.method;
  if (query.status !== "ALL") filter.status = query.status;
  const dateFilter = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (dateFilter) filter.createdAt = dateFilter;
  const amountFilter = buildNumberRangeFilter(query.amountMin, query.amountMax);
  if (amountFilter) filter.amount = amountFilter;

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    const [customerIds, orderIds] = await Promise.all([
      resolveCustomerIdsByText(tenantId, query.search),
      resolveOrderIdsByNumber(tenantId, query.search),
    ]);
    filter.$or = [
      { gatewayTransactionId: pattern },
      { customerId: { $in: customerIds } },
      { orderId: { $in: orderIds } },
    ];
  }

  return filter;
}

/**
 * The Payment History listing (Business Owner/Manager) — every payment
 * across all orders, filterable/paginated, distinct from the dashboard's
 * today-only summary counters (dashboard.service.js).
 */
export async function listPayments(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = await buildPaymentFilter(tenantId, query);

  const skip = (query.page - 1) * query.limit;
  const sort = buildSortOption(query.sortBy, query.sortOrder, PAYMENT_SORT_FIELDS, PAYMENT_DEFAULT_SORT);
  const [payments, total] = await Promise.all([
    Payment.find(filter).sort(sort).skip(skip).limit(query.limit),
    Payment.countDocuments(filter),
  ]);

  const orderIds = payments.map((p) => p.orderId);
  const customerIds = [...new Set(payments.map((p) => String(p.customerId)))];
  const [orders, customers] = await Promise.all([
    orderIds.length
      ? Order.find({ businessId: tenantId, _id: { $in: orderIds } }).select("orderNumber")
      : [],
    customerIds.length
      ? Customer.find({ businessId: tenantId, _id: { $in: customerIds } }).select("name")
      : [],
  ]);
  const orderMap = new Map(orders.map((o) => [String(o._id), o]));
  const customerMap = new Map(customers.map((c) => [String(c._id), c]));

  return {
    payments: payments.map((p) =>
      sanitizePaymentListItem(
        p,
        orderMap.get(String(p.orderId)),
        customerMap.get(String(p.customerId))
      )
    ),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Read-only aggregate totals for the Payments page's summary tiles — same
 * filter as listPayments (via buildPaymentFilter) so the numbers always
 * describe exactly the rows the table beneath them is showing, but summed
 * across every matching payment rather than just the current page.
 */
export async function getPaymentsSummary(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = await buildPaymentFilter(tenantId, query);
  // Unlike .find()/.countDocuments() above, .aggregate() does not cast query
  // values against the schema — businessId must be cast to ObjectId
  // explicitly or $match silently matches zero documents.
  const aggregateFilter = { ...filter, businessId: new mongoose.Types.ObjectId(tenantId) };

  const isPaid = { $eq: ["$status", PAYMENT_STATUS.PAID] };
  const isOnline = { $eq: ["$method", PAYMENT_METHOD.ONLINE] };
  const isCod = { $eq: ["$method", PAYMENT_METHOD.COD] };
  const isPendingCod = {
    $and: [{ $eq: ["$status", PAYMENT_STATUS.PENDING] }, isCod],
  };

  const [result] = await Payment.aggregate([
    { $match: aggregateFilter },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: { $cond: [isPaid, "$amount", 0] } },
        onlineRevenue: {
          $sum: { $cond: [{ $and: [isPaid, isOnline] }, "$amount", 0] },
        },
        codRevenue: { $sum: { $cond: [{ $and: [isPaid, isCod] }, "$amount", 0] } },
        pendingCod: { $sum: { $cond: [isPendingCod, "$amount", 0] } },
      },
    },
  ]);

  return {
    totalRevenue: result?.totalRevenue ?? 0,
    onlineRevenue: result?.onlineRevenue ?? 0,
    codRevenue: result?.codRevenue ?? 0,
    pendingCod: result?.pendingCod ?? 0,
  };
}
