import { Customer, Order } from "@/server/models";
import { escapeRegex } from "@/server/utils/queryHelpers";

/**
 * Resolves which Customer ids (of this tenant) match free text across
 * name/phone/email — the shared "search matches the linked customer" step
 * used by Order/Payment/Invoice list search, extracted from the near-
 * identical logic previously duplicated in order.service.js and
 * invoice.service.js. Each caller still builds its own entity-specific `$or`
 * around the returned ids (orderNumber/invoiceNumber/gatewayTransactionId
 * differ per entity).
 */
export async function resolveCustomerIdsByText(businessId, search) {
  const pattern = new RegExp(escapeRegex(search), "i");
  const customers = await Customer.find({
    businessId,
    $or: [{ name: pattern }, { phone: pattern }, { email: pattern }],
  }).select("_id");
  return customers.map((c) => c._id);
}

/** Resolves which Order ids (of this tenant) match a free-text orderNumber search. */
export async function resolveOrderIdsByNumber(businessId, search) {
  const pattern = new RegExp(escapeRegex(search), "i");
  const orders = await Order.find({ businessId, orderNumber: pattern }).select("_id");
  return orders.map((o) => o._id);
}
