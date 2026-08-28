import { Business, User } from "@/server/models";
import { ROLES } from "@/server/constants/roles";
import { hashPassword } from "@/server/utils/password";
import { createCustomer } from "@/server/services/customer.service";
import { createDeliveryExecutive } from "@/server/services/deliveryStaff.service";
import { createOrder } from "@/server/services/order.service";
import { PAYMENT_METHOD } from "@/server/constants/paymentMethod";

// Fixture data below is built by calling the app's own real service
// functions wherever those don't require an HTTP request context
// (next/headers `cookies()` — only auth.service.js's register/login/
// logout/refresh touch that, so those alone are excluded here and covered
// instead by the integration suite against a real running server). Using the
// real services rather than hand-rolled documents means a unit test's
// fixtures already exercise validation, defaulting, and id-wiring exactly
// the way production traffic would.

let seq = 0;
function next() {
  seq += 1;
  return seq;
}

export function uniqueSlug(prefix) {
  return `${prefix}-${Date.now()}-${next()}`.toLowerCase();
}

export function uniqueEmail(prefix) {
  return `${prefix}.${Date.now()}.${next()}@example.test`;
}

export function uniquePhone() {
  return String(9000000000 + next());
}

export const TEST_PASSWORD = "TestPass123";

export const testMeta = { ipAddress: "127.0.0.1", userAgent: "vitest" };

/**
 * A Business + its Owner User, constructed directly (not via
 * auth.service.js's registerBusinessOwner, which issues cookies through
 * next/headers and therefore needs a real request context — see
 * tests/integration for registration itself being exercised over HTTP).
 * Mirrors what registerBusinessOwner writes, minus session issuance.
 */
export async function createTestBusiness(overrides = {}) {
  const business = await Business.create({
    name: overrides.name ?? `Test Business ${next()}`,
    slug: overrides.slug ?? uniqueSlug("test-biz"),
    businessType: overrides.businessType ?? "OTHER",
    contactEmail: overrides.contactEmail ?? uniqueEmail("business"),
    contactPhone: overrides.contactPhone ?? uniquePhone(),
    ...overrides.businessFields,
  });

  const passwordHash = await hashPassword(TEST_PASSWORD);
  const owner = await User.create({
    businessId: business._id,
    role: ROLES.BUSINESS_OWNER,
    name: overrides.ownerName ?? "Test Owner",
    email: overrides.ownerEmail ?? uniqueEmail("owner"),
    passwordHash,
    phone: uniquePhone(),
  });
  business.ownerUserId = owner._id;
  await business.save();

  return { business, owner };
}

export async function createTestManager(business, overrides = {}) {
  const passwordHash = await hashPassword(TEST_PASSWORD);
  return User.create({
    businessId: business._id,
    role: ROLES.BUSINESS_MANAGER,
    name: overrides.name ?? "Test Manager",
    email: overrides.email ?? uniqueEmail("manager"),
    passwordHash,
    phone: uniquePhone(),
  });
}

/** Returns the sanitized customer object from customer.service.js. */
export async function createTestCustomer(actingUser, overrides = {}) {
  return createCustomer(actingUser, {
    name: overrides.name ?? "Test Customer",
    phone: overrides.phone ?? uniquePhone(),
    email: overrides.email,
    addresses: overrides.addresses ?? [
      {
        line1: "1 Test Street",
        city: "Testville",
        isDefault: true,
        ...(overrides.geo
          ? { latitude: overrides.geo.lat, longitude: overrides.geo.lng }
          : {}),
      },
    ],
  });
}

/**
 * Returns { staff (sanitized), user (raw Mongoose User doc) } — most
 * business-logic tests need the raw User doc to pass as the "acting user"
 * into deliveryExecution.service.js functions, which expect the same shape
 * authenticateRequest() returns.
 */
export async function createTestDeliveryExecutive(actingUser, overrides = {}) {
  const staff = await createDeliveryExecutive(actingUser, {
    name: overrides.name ?? "Test Executive",
    email: overrides.email ?? uniqueEmail("exec"),
    password: overrides.password ?? TEST_PASSWORD,
    phone: overrides.phone ?? uniquePhone(),
    employeeCode: overrides.employeeCode ?? `EMP-${next()}`,
  });
  const user = await User.findById(staff.userId);
  return { staff, user };
}

/** Returns the full order-detail shape from order.service.js's getOrder. */
export async function createTestOrder(actingUser, customerId, overrides = {}) {
  return createOrder(
    actingUser,
    {
      customerId,
      deliveryAddress: overrides.deliveryAddress ?? {
        line1: "1 Test Street",
        city: "Testville",
      },
      items: overrides.items ?? [{ name: "Widget", quantity: 1, unitPrice: 100 }],
      paymentMethod: overrides.paymentMethod ?? PAYMENT_METHOD.COD,
      discount: overrides.discount ?? 0,
      ...(overrides.deliveryFee !== undefined
        ? { deliveryFee: overrides.deliveryFee }
        : {}),
    },
    testMeta
  );
}

/** End-to-end fixture: business + owner + customer + active executive + a fresh PENDING order. */
export async function createOrderScenario(overrides = {}) {
  const { business, owner } = await createTestBusiness(overrides.business);
  const customer = await createTestCustomer(owner, overrides.customer);
  const { staff, user: executiveUser } = await createTestDeliveryExecutive(
    owner,
    overrides.executive
  );
  const order = await createTestOrder(owner, customer.id, overrides.order);
  return { business, owner, customer, staff, executiveUser, order };
}
