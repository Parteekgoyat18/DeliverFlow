import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Invoice, Order, Customer, Business, Payment, Counter } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError } from "@/server/errors/AppError";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { PAYMENT_STATUS } from "@/server/constants/paymentStatus";
import { INVOICE_STATUS } from "@/server/constants/invoiceStatus";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent } from "@/server/services/auditLog.service";
import { resolveOwnCustomer } from "@/server/services/customer.service";
import {
  buildPagination,
  buildDateRangeFilter,
  buildSortOption,
} from "@/server/utils/queryHelpers";

// Client-input sortBy is validated by a zod enum first (listInvoicesQuerySchema)
// and re-checked against this allowlist as a second guard.
const INVOICE_SORT_FIELDS = {
  createdAt: "createdAt",
  totalAmount: "totalAmount",
  issuedAt: "issuedAt",
  invoiceNumber: "invoiceNumber",
};
const INVOICE_DEFAULT_SORT = { createdAt: -1 };

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

function sanitizeAddress(address) {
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
 * Loads an invoice scoped to the caller's tenant — a bad id or a real id
 * belonging to another business both resolve to 404, same
 * existence-isn't-leaked convention as every other cross-tenant lookup in
 * this codebase (see order.service.js's findTenantOrderDoc).
 */
async function findTenantInvoiceDoc(tenantId, invoiceId) {
  if (!mongoose.isValidObjectId(invoiceId)) {
    throw new NotFoundError("Invoice not found");
  }
  const invoice = await Invoice.findOne({ _id: invoiceId, businessId: tenantId });
  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }
  return invoice;
}

async function nextInvoiceNumber(tenantId, session) {
  const counter = await Counter.findOneAndUpdate(
    { businessId: tenantId, key: "invoiceNumber" },
    { $inc: { value: 1 } },
    { upsert: true, new: true, session }
  );
  return `INV-${String(counter.value).padStart(5, "0")}`;
}

/**
 * Generates the invoice for a just-completed order — called from
 * orderStateMachine.service.js right after an order transitions to
 * DELIVERED (this feature's "generated for a successfully completed order"
 * requirement). Idempotent: a second call for the same order (a retry, or a
 * race with itself) returns the existing invoice instead of creating a
 * duplicate — enforced both by an upfront check and, as the real backstop
 * under concurrency, `Invoice.orderId`'s unique index. Amounts are
 * snapshotted from the order at generation time rather than referencing it
 * live, since an invoice is a financial record that must not silently
 * change later. Never throws for "this isn't generatable" reasons — the
 * caller treats generation as best-effort and logs failures, same posture as
 * this codebase's notification dispatch.
 */
export async function generateInvoiceForOrder(tenantId, order, actor, meta) {
  await connectToDatabase();

  if (order.status !== ORDER_STATUS.DELIVERED) {
    return null;
  }

  const existing = await Invoice.findOne({ businessId: tenantId, orderId: order._id });
  if (existing) {
    return existing;
  }

  const payment = await Payment.findOne({ _id: order.paymentId, businessId: tenantId });
  if (!payment) {
    return null;
  }

  // No tax computation exists in this app — reuses Order's own totalAmount
  // (already subtotal + deliveryFee - discount, clamped >= 0 at order
  // creation) rather than re-deriving it, so this can never drift from the
  // order's own math.
  const taxAmount = 0;
  const totalAmount = order.totalAmount + taxAmount;
  const invoiceNumber = await nextInvoiceNumber(tenantId);

  let invoice;
  try {
    invoice = await Invoice.create({
      businessId: tenantId,
      orderId: order._id,
      customerId: order.customerId,
      paymentId: payment._id,
      invoiceNumber,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      discountAmount: order.discount,
      taxAmount,
      totalAmount,
      status: INVOICE_STATUS.ISSUED,
      issuedAt: new Date(),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      // Lost a race with a concurrent call — the other one already created
      // it, so this is a safe no-op rather than a duplicate.
      return Invoice.findOne({ businessId: tenantId, orderId: order._id });
    }
    throw error;
  }

  // `actor` is the user whose action (completing the delivery) triggered
  // generation — this function has no human actor of its own, it's a side
  // effect. Best-effort: this whole function is already called from
  // orderStateMachine.service.js inside a `.catch()`, so a logging failure
  // here surfaces the same way a generation failure would.
  await recordAuditEvent({
    actor,
    action: AUDIT_ACTION.INVOICE_GENERATED,
    entityType: AUDIT_ENTITY_TYPE.INVOICE,
    entityId: invoice._id,
    entityLabel: invoice.invoiceNumber,
    businessId: tenantId,
    newState: { totalAmount: invoice.totalAmount, status: invoice.status },
    meta,
  });

  return invoice;
}

/**
 * Keeps an already-issued invoice's status in sync with its payment settling
 * — called from every place Payment.status can reach PAID/REFUNDED
 * (payment.service.js's online verify/COD collection/webhook, and
 * order.service.js's manual payment-status update). Only moves ISSUED ->
 * PAID and PAID -> REFUNDED; never overwrites DRAFT/CANCELLED, which are
 * states this codebase's automatic paths never produce and shouldn't
 * silently clobber. Never throws — a payment settling must never fail
 * because invoice bookkeeping hit a snag, same posture as
 * notification.service.js.
 */
export async function syncInvoiceStatusOnPayment(tenantId, orderId, paymentStatus) {
  try {
    await connectToDatabase();
    const invoice = await Invoice.findOne({ businessId: tenantId, orderId });
    if (!invoice) return;

    if (
      paymentStatus === PAYMENT_STATUS.PAID &&
      invoice.status === INVOICE_STATUS.ISSUED
    ) {
      invoice.status = INVOICE_STATUS.PAID;
      await invoice.save();
    } else if (
      paymentStatus === PAYMENT_STATUS.REFUNDED &&
      invoice.status === INVOICE_STATUS.PAID
    ) {
      invoice.status = INVOICE_STATUS.REFUNDED;
      await invoice.save();
    }
  } catch (error) {
    console.error("[invoice.service] syncInvoiceStatusOnPayment failed", error);
  }
}

function sanitizeInvoiceListItem(invoice, customer, order, payment) {
  return {
    id: String(invoice._id),
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    customerName: customer?.name ?? "Unknown customer",
    orderId: String(invoice.orderId),
    orderNumber: order?.orderNumber ?? null,
    totalAmount: invoice.totalAmount,
    paymentMethod: payment?.method ?? null,
    paymentStatus: payment?.status ?? null,
    issuedAt: invoice.issuedAt ?? null,
    createdAt: invoice.createdAt,
  };
}

/**
 * Resolves which Order/Customer ids (of this tenant) match a free-text
 * search, so the invoice-list query can search across invoice number,
 * customer name/phone, and order number — same two-query approach as
 * order.service.js's resolveCustomerSearchIds, deliberately avoiding an
 * aggregation `$lookup`.
 */
async function resolveInvoiceSearchFilter(tenantId, search) {
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "i");

  const [customers, orders] = await Promise.all([
    Customer.find({
      businessId: tenantId,
      $or: [{ name: pattern }, { phone: pattern }],
    }).select("_id"),
    Order.find({ businessId: tenantId, orderNumber: pattern }).select("_id"),
  ]);

  return {
    $or: [
      { invoiceNumber: pattern },
      { customerId: { $in: customers.map((c) => c._id) } },
      { orderId: { $in: orders.map((o) => o._id) } },
    ],
  };
}

/** Business Owner/Manager invoice listing — search, status/payment-status filter, date range, pagination. */
export async function listInvoices(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const filter = { businessId: tenantId };

  if (query.status !== "ALL") filter.status = query.status;

  const dateFilter = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (dateFilter) filter.createdAt = dateFilter;

  if (query.search) {
    Object.assign(filter, await resolveInvoiceSearchFilter(tenantId, query.search));
  }

  if (query.paymentStatus !== "ALL") {
    const payments = await Payment.find({
      businessId: tenantId,
      status: query.paymentStatus,
    }).select("_id");
    filter.paymentId = { $in: payments.map((p) => p._id) };
  }

  const skip = (query.page - 1) * query.limit;
  const sort = buildSortOption(query.sortBy, query.sortOrder, INVOICE_SORT_FIELDS, INVOICE_DEFAULT_SORT);
  const [invoices, total] = await Promise.all([
    Invoice.find(filter).sort(sort).skip(skip).limit(query.limit),
    Invoice.countDocuments(filter),
  ]);

  const customerIds = [...new Set(invoices.map((i) => String(i.customerId)))];
  const orderIds = invoices.map((i) => i.orderId);
  const paymentIds = invoices.map((i) => i.paymentId);

  const [customers, orders, payments] = await Promise.all([
    customerIds.length
      ? Customer.find({ businessId: tenantId, _id: { $in: customerIds } }).select("name")
      : [],
    orderIds.length
      ? Order.find({ businessId: tenantId, _id: { $in: orderIds } }).select("orderNumber")
      : [],
    paymentIds.length
      ? Payment.find({ businessId: tenantId, _id: { $in: paymentIds } }).select(
          "method status"
        )
      : [],
  ]);
  const customerMap = new Map(customers.map((c) => [String(c._id), c]));
  const orderMap = new Map(orders.map((o) => [String(o._id), o]));
  const paymentMap = new Map(payments.map((p) => [String(p._id), p]));

  return {
    invoices: invoices.map((invoice) =>
      sanitizeInvoiceListItem(
        invoice,
        customerMap.get(String(invoice.customerId)),
        orderMap.get(String(invoice.orderId)),
        paymentMap.get(String(invoice.paymentId))
      )
    ),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Full invoice detail — business/customer info, the order's delivery
 * address/items/order number/order date, the invoice's own frozen amounts,
 * and the linked payment's method/status (read live, since unlike the
 * amounts, payment status is *supposed* to reflect the current real-world
 * state — this feature's "view payment status" requirement). Shared by both
 * the Business Owner/Manager detail view and the Customer's own view, and by
 * the HTML renderer below.
 */
async function composeInvoiceDetail(tenantId, invoice) {
  const [order, customer, business, payment] = await Promise.all([
    Order.findOne({ _id: invoice.orderId, businessId: tenantId }),
    Customer.findOne({ _id: invoice.customerId, businessId: tenantId }),
    Business.findById(tenantId),
    Payment.findOne({ _id: invoice.paymentId, businessId: tenantId }),
  ]);

  return {
    id: String(invoice._id),
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    business: business
      ? {
          id: String(business._id),
          name: business.name,
          contactEmail: business.contactEmail ?? null,
          contactPhone: business.contactPhone ?? null,
          address: sanitizeAddress(business.address),
        }
      : null,
    customer: customer
      ? {
          id: String(customer._id),
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? null,
        }
      : null,
    deliveryAddress: sanitizeAddress(order?.deliveryAddress),
    order: order
      ? {
          id: String(order._id),
          orderNumber: order.orderNumber,
          orderDate: order.createdAt,
          status: order.status,
        }
      : null,
    items: (order?.items ?? []).map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.quantity * item.unitPrice,
    })),
    subtotal: invoice.subtotal,
    deliveryFee: invoice.deliveryFee,
    discountAmount: invoice.discountAmount,
    taxAmount: invoice.taxAmount,
    totalAmount: invoice.totalAmount,
    payment: payment
      ? {
          method: payment.method,
          status: payment.status,
          paidAt: payment.paidAt ?? null,
        }
      : null,
    issuedAt: invoice.issuedAt ?? null,
    createdAt: invoice.createdAt,
  };
}

export async function getInvoice(user, invoiceId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const invoice = await findTenantInvoiceDoc(tenantId, invoiceId);
  return composeInvoiceDetail(tenantId, invoice);
}

/** Customer-portal invoice listing — scoped to the caller's own Customer record only. */
export async function listMyInvoices(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await resolveOwnCustomer(user);

  const filter = { businessId: tenantId, customerId: customer._id };
  if (query.status !== "ALL") filter.status = query.status;

  const skip = (query.page - 1) * query.limit;
  const [invoices, total] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    Invoice.countDocuments(filter),
  ]);

  const orderIds = invoices.map((i) => i.orderId);
  const paymentIds = invoices.map((i) => i.paymentId);
  const [orders, payments] = await Promise.all([
    orderIds.length
      ? Order.find({ businessId: tenantId, _id: { $in: orderIds } }).select("orderNumber")
      : [],
    paymentIds.length
      ? Payment.find({ businessId: tenantId, _id: { $in: paymentIds } }).select(
          "method status"
        )
      : [],
  ]);
  const orderMap = new Map(orders.map((o) => [String(o._id), o]));
  const paymentMap = new Map(payments.map((p) => [String(p._id), p]));

  return {
    invoices: invoices.map((invoice) =>
      sanitizeInvoiceListItem(
        invoice,
        customer,
        orderMap.get(String(invoice.orderId)),
        paymentMap.get(String(invoice.paymentId))
      )
    ),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Customer-portal invoice detail — the `customerId` clause is what makes
 * this "their own invoices only": a real invoiceId belonging to the same
 * business but a *different* customer 404s exactly like a cross-tenant one
 * does, never leaking that it exists.
 */
export async function getMyInvoice(user, invoiceId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const customer = await resolveOwnCustomer(user);

  if (!mongoose.isValidObjectId(invoiceId)) {
    throw new NotFoundError("Invoice not found");
  }
  const invoice = await Invoice.findOne({
    _id: invoiceId,
    businessId: tenantId,
    customerId: customer._id,
  });
  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  return composeInvoiceDetail(tenantId, invoice);
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );
}

function formatAddressHtml(address) {
  if (!address) return "—";
  return [
    address.line1,
    address.line2,
    address.landmark,
    address.city,
    address.state,
    address.postalCode,
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join("<br />");
}

/**
 * Renders a self-contained, printable invoice document — no external
 * assets, so it still opens correctly once downloaded. This app has no PDF
 * library (none is justified by the architecture doc), so "download" hands
 * back HTML the browser can view or print-to-PDF, the same lightweight
 * pattern used for every other document-shaped output in the codebase.
 * Every dynamic value is HTML-escaped before interpolation — this is served
 * with a download disposition, but still executes as a normal HTML document
 * if the user opens it.
 */
export function renderInvoiceHtml(detail) {
  const itemRows = detail.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td class="num">${item.quantity}</td>
          <td class="num">${formatCurrency(item.unitPrice)}</td>
          <td class="num">${formatCurrency(item.subtotal)}</td>
        </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Invoice ${escapeHtml(detail.invoiceNumber)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 40px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1f2937; padding-bottom: 16px; margin-bottom: 24px; }
  .header h1 { margin: 0 0 4px; font-size: 22px; }
  .muted { color: #6b7280; font-size: 13px; }
  .section-title { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280; margin-bottom: 6px; }
  .grid { display: flex; gap: 40px; margin-bottom: 24px; }
  .grid > div { flex: 1; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th, td { padding: 8px 6px; border-bottom: 1px solid #e5e7eb; text-align: left; font-size: 14px; }
  th { font-size: 12px; text-transform: uppercase; color: #6b7280; }
  td.num, th.num { text-align: right; }
  .totals { width: 320px; margin-left: auto; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; font-size: 14px; }
  .totals .grand { border-top: 2px solid #1f2937; margin-top: 6px; padding-top: 8px; font-weight: bold; font-size: 16px; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px; background: #eef2ff; color: #3730a3; }
  .footer { margin-top: 32px; font-size: 12px; color: #9ca3af; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(detail.business?.name ?? "")}</h1>
      <div class="muted">${formatAddressHtml(detail.business?.address)}</div>
      <div class="muted">
        ${escapeHtml(detail.business?.contactEmail ?? "")}
        ${detail.business?.contactPhone ? " · " + escapeHtml(detail.business.contactPhone) : ""}
      </div>
    </div>
    <div style="text-align: right;">
      <h1>INVOICE</h1>
      <div class="muted">#${escapeHtml(detail.invoiceNumber)}</div>
      <div class="muted">Issued ${escapeHtml(formatDateTime(detail.issuedAt ?? detail.createdAt))}</div>
      <div style="margin-top: 6px;"><span class="badge">${escapeHtml(detail.status)}</span></div>
    </div>
  </div>

  <div class="grid">
    <div>
      <div class="section-title">Bill to</div>
      <div>${escapeHtml(detail.customer?.name ?? "")}</div>
      <div class="muted">${escapeHtml(detail.customer?.phone ?? "")}</div>
      <div class="muted">${escapeHtml(detail.customer?.email ?? "")}</div>
    </div>
    <div>
      <div class="section-title">Delivery address</div>
      <div class="muted">${formatAddressHtml(detail.deliveryAddress)}</div>
    </div>
    <div>
      <div class="section-title">Order</div>
      <div>#${escapeHtml(detail.order?.orderNumber ?? "")}</div>
      <div class="muted">${escapeHtml(formatDateTime(detail.order?.orderDate))}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th class="num">Qty</th>
        <th class="num">Unit price</th>
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="totals">
    <div><span>Subtotal</span><span>${formatCurrency(detail.subtotal)}</span></div>
    <div><span>Delivery fee</span><span>${formatCurrency(detail.deliveryFee)}</span></div>
    <div><span>Discount</span><span>-${formatCurrency(detail.discountAmount)}</span></div>
    ${detail.taxAmount ? `<div><span>Tax</span><span>${formatCurrency(detail.taxAmount)}</span></div>` : ""}
    <div class="grand"><span>Total</span><span>${formatCurrency(detail.totalAmount)}</span></div>
  </div>

  <div class="grid">
    <div>
      <div class="section-title">Payment</div>
      <div>${escapeHtml(detail.payment?.method ?? "—")}</div>
      <div class="muted">Status: ${escapeHtml(detail.payment?.status ?? "—")}</div>
    </div>
  </div>

  <div class="footer">Generated by DeliverFlow · ${escapeHtml(formatDateTime(detail.createdAt))}</div>
</body>
</html>`;
}
