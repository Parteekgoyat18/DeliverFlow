import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { Complaint, Customer, Order, User } from "@/server/models";
import { getTenantId } from "@/server/utils/tenant";
import { NotFoundError } from "@/server/errors/AppError";
import { classifyComplaint } from "@/server/services/complaintClassifier.service";

function sanitizeAiAnalysis(aiAnalysis) {
  return {
    status: aiAnalysis.status,
    category: aiAnalysis.category ?? null,
    priority: aiAnalysis.priority ?? null,
    sentiment: aiAnalysis.sentiment ?? null,
    recommendedAction: aiAnalysis.recommendedAction ?? null,
    error: aiAnalysis.error ?? null,
    analyzedAt: aiAnalysis.analyzedAt ?? null,
  };
}

function sanitizeComplaint(complaint, { customer, order, submittedByUser } = {}) {
  return {
    id: String(complaint._id),
    description: complaint.description,
    status: complaint.status,
    resolutionNotes: complaint.resolutionNotes ?? null,
    aiAnalysis: sanitizeAiAnalysis(complaint.aiAnalysis),
    customer: customer
      ? { id: String(customer._id), name: customer.name, phone: customer.phone }
      : { id: String(complaint.customerId), name: null, phone: null },
    order: order ? { id: String(order._id), orderNumber: order.orderNumber } : null,
    submittedBy: submittedByUser
      ? { id: String(submittedByUser._id), name: submittedByUser.name }
      : { id: String(complaint.submittedBy), name: null },
    createdAt: complaint.createdAt,
    updatedAt: complaint.updatedAt,
  };
}

/**
 * Loads a complaint scoped to the caller's tenant — a bad id or one
 * belonging to another business both resolve to 404, same
 * existence-isn't-leaked convention as every other cross-tenant lookup in
 * this codebase (see customer.service.js's findTenantCustomer).
 */
async function findTenantComplaint(tenantId, complaintId) {
  if (!mongoose.isValidObjectId(complaintId)) {
    throw new NotFoundError("Complaint not found");
  }
  const complaint = await Complaint.findOne({ _id: complaintId, businessId: tenantId });
  if (!complaint) {
    throw new NotFoundError("Complaint not found");
  }
  return complaint;
}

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

async function findTenantOrder(tenantId, orderId) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new NotFoundError("Order not found");
  }
  const order = await Order.findOne({ _id: orderId, businessId: tenantId });
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  return order;
}

function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/**
 * Batch-resolves the Customer/Order/User docs a list of complaints
 * reference, via plain follow-up queries rather than `.populate()` (this
 * codebase's established pattern for tenant-scoped refs — see
 * order.service.js) — returns lookup Maps keyed by string id.
 */
async function resolveComplaintRefs(tenantId, complaints) {
  const customerIds = [...new Set(complaints.map((c) => String(c.customerId)))];
  const orderIds = [
    ...new Set(complaints.filter((c) => c.orderId).map((c) => String(c.orderId))),
  ];
  const userIds = [...new Set(complaints.map((c) => String(c.submittedBy)))];

  const [customers, orders, users] = await Promise.all([
    Customer.find({ businessId: tenantId, _id: { $in: customerIds } }).select(
      "name phone"
    ),
    orderIds.length
      ? Order.find({ businessId: tenantId, _id: { $in: orderIds } }).select("orderNumber")
      : [],
    User.find({ businessId: tenantId, _id: { $in: userIds } }).select("name"),
  ]);

  return {
    customerById: new Map(customers.map((c) => [String(c._id), c])),
    orderById: new Map(orders.map((o) => [String(o._id), o])),
    userById: new Map(users.map((u) => [String(u._id), u])),
  };
}

export async function createComplaint(user, input) {
  await connectToDatabase();
  const tenantId = getTenantId(user);

  const customer = await findTenantCustomer(tenantId, input.customerId);
  const order = input.orderId ? await findTenantOrder(tenantId, input.orderId) : null;

  const complaint = await Complaint.create({
    businessId: tenantId,
    customerId: customer._id,
    orderId: order?._id ?? null,
    submittedBy: user._id,
    description: input.description,
  });

  // Classified synchronously — this codebase has no background-job
  // infrastructure yet (Cloudinary uploads and Razorpay calls are also
  // synchronous), and classifyComplaint has its own request timeout and
  // never throws, so this can't hang or fail the complaint creation itself.
  const analysis = await classifyComplaint(input.description);
  complaint.aiAnalysis = { ...analysis, analyzedAt: new Date() };
  await complaint.save();

  return sanitizeComplaint(complaint, { customer, order, submittedByUser: user });
}

export async function listComplaints(user, query) {
  await connectToDatabase();
  const tenantId = getTenantId(user);

  const filter = { businessId: tenantId };
  if (query.status !== "ALL") filter.status = query.status;
  if (query.category !== "ALL") filter["aiAnalysis.category"] = query.category;
  if (query.priority !== "ALL") filter["aiAnalysis.priority"] = query.priority;

  const skip = (query.page - 1) * query.limit;
  const [complaints, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    Complaint.countDocuments(filter),
  ]);

  const { customerById, orderById, userById } = await resolveComplaintRefs(
    tenantId,
    complaints
  );

  return {
    complaints: complaints.map((complaint) =>
      sanitizeComplaint(complaint, {
        customer: customerById.get(String(complaint.customerId)),
        order: complaint.orderId ? orderById.get(String(complaint.orderId)) : null,
        submittedByUser: userById.get(String(complaint.submittedBy)),
      })
    ),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getComplaint(user, complaintId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const complaint = await findTenantComplaint(tenantId, complaintId);

  const { customerById, orderById, userById } = await resolveComplaintRefs(tenantId, [
    complaint,
  ]);

  return sanitizeComplaint(complaint, {
    customer: customerById.get(String(complaint.customerId)),
    order: complaint.orderId ? orderById.get(String(complaint.orderId)) : null,
    submittedByUser: userById.get(String(complaint.submittedBy)),
  });
}

export async function setComplaintStatus(user, complaintId, { status, resolutionNotes }) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const complaint = await findTenantComplaint(tenantId, complaintId);

  complaint.status = status;
  if (resolutionNotes !== undefined) complaint.resolutionNotes = resolutionNotes;
  await complaint.save();

  const { customerById, orderById, userById } = await resolveComplaintRefs(tenantId, [
    complaint,
  ]);
  return sanitizeComplaint(complaint, {
    customer: customerById.get(String(complaint.customerId)),
    order: complaint.orderId ? orderById.get(String(complaint.orderId)) : null,
    submittedByUser: userById.get(String(complaint.submittedBy)),
  });
}

/**
 * Manually re-runs AI classification — the escape hatch for a complaint
 * whose aiAnalysis.status is FAILED/UNAVAILABLE (AI was down or misconfigured
 * when it was logged), so a fixed API key or a transient outage doesn't
 * strand a complaint without analysis forever.
 */
export async function retryComplaintAiAnalysis(user, complaintId) {
  await connectToDatabase();
  const tenantId = getTenantId(user);
  const complaint = await findTenantComplaint(tenantId, complaintId);

  const analysis = await classifyComplaint(complaint.description);
  complaint.aiAnalysis = { ...analysis, analyzedAt: new Date() };
  await complaint.save();

  const { customerById, orderById, userById } = await resolveComplaintRefs(tenantId, [
    complaint,
  ]);
  return sanitizeComplaint(complaint, {
    customer: customerById.get(String(complaint.customerId)),
    order: complaint.orderId ? orderById.get(String(complaint.orderId)) : null,
    submittedByUser: userById.get(String(complaint.submittedBy)),
  });
}
