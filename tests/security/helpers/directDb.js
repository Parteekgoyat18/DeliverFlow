import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// Used ONLY to arrange preconditions the real HTTP API can't reach in a test
// environment — specifically, "a payment that already has a gateway order id"
// (initiateOnlinePayment calls the live Razorpay REST API, which tests must
// never do — no real credentials, no network dependency, no risk to a real
// account). The assertions themselves always go through the real webhook
// endpoint over HTTP; this file never stands in for the code under test.
// Connects directly to the same throwaway in-memory MongoDB the test server
// uses (MONGODB_URI is loaded into process.env by setupFile.integration.js).

let connection;

async function getConnection() {
  if (!connection) {
    connection = await mongoose.createConnection(process.env.MONGODB_URI).asPromise();
  }
  return connection;
}

const paymentSchema = new mongoose.Schema({}, { strict: false, collection: "payments" });

export async function markPaymentAwaitingGateway(paymentId, { gatewayOrderId }) {
  const conn = await getConnection();
  const Payment = conn.models.Payment || conn.model("Payment", paymentSchema);
  await Payment.updateOne(
    { _id: new mongoose.Types.ObjectId(paymentId) },
    {
      $set: {
        gateway: "RAZORPAY",
        online: { gatewayOrderId, initiatedAt: new Date() },
      },
    }
  );
}

export async function readPaymentRaw(paymentId) {
  const conn = await getConnection();
  const Payment = conn.models.Payment || conn.model("Payment", paymentSchema);
  return Payment.findById(paymentId).lean();
}

// The sanitized order-detail API response never exposes the raw Payment
// document id (order.service.js's getOrder only nests {payment: {...}} with
// no id field) — tests that need it to arrange gateway-callback preconditions
// look it up the same way the app itself does internally, by orderId.
export async function findPaymentByOrderId(businessId, orderId) {
  const conn = await getConnection();
  const Payment = conn.models.Payment || conn.model("Payment", paymentSchema);
  return Payment.findOne({
    businessId: new mongoose.Types.ObjectId(businessId),
    orderId: new mongoose.Types.ObjectId(orderId),
  }).lean();
}

const userSchema = new mongoose.Schema({}, { strict: false, collection: "users" });

/**
 * There is deliberately no HTTP registration endpoint for SUPER_ADMIN
 * (auth.service.js / scripts/create-super-admin.js's own comment — a
 * self-service path to the platform's most privileged role would be a
 * standing attack surface). scripts/create-super-admin.js bootstraps one by
 * writing straight to MongoDB; this mirrors exactly that for tests, then
 * hands back real credentials so the test logs in through the actual
 * /api/v1/auth/login endpoint like any other account.
 */
export async function createSuperAdminDirect({ name, email, password }) {
  const conn = await getConnection();
  const User = conn.models.User || conn.model("User", userSchema);
  const passwordHash = await bcrypt.hash(
    password,
    Number(process.env.BCRYPT_SALT_ROUNDS ?? 10)
  );
  await User.create({ role: "SUPER_ADMIN", name, email, passwordHash, isActive: true });
}
