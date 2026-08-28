// Fixture builders for the integration/security suites — every one of these
// goes through the real HTTP API (never a direct DB write), so a fixture
// being buildable at all is itself part of what's being tested.
import { createApiClient } from "./apiClient.js";

let seq = 0;
function next() {
  seq += 1;
  return seq;
}

export const TEST_PASSWORD = "TestPass123";

export function uniqueEmail(prefix) {
  return `${prefix}.${Date.now()}.${next()}@example.test`;
}

export function uniquePhone() {
  return String(9100000000 + next());
}

export function uniqueBusinessName(prefix = "Test Biz") {
  return `${prefix} ${Date.now()}-${next()}`;
}

/** Registers a fresh Business + Owner on a brand-new client (its cookies are the owner's session). */
export async function registerBusiness(overrides = {}) {
  const client = createApiClient();
  const email = overrides.email ?? uniqueEmail("owner");
  const res = await client.post("/api/v1/auth/register-business", {
    businessName: overrides.businessName ?? uniqueBusinessName(),
    businessType: overrides.businessType ?? "OTHER",
    name: overrides.name ?? "Test Owner",
    email,
    password: overrides.password ?? TEST_PASSWORD,
    phone: overrides.phone ?? uniquePhone(),
  });
  if (res.status !== 201) {
    throw new Error(`registerBusiness failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return {
    client,
    email,
    password: overrides.password ?? TEST_PASSWORD,
    ...res.body.data,
  };
}

export async function loginAs(email, password, extra = {}) {
  const client = createApiClient();
  const res = await client.post("/api/v1/auth/login", { email, password, ...extra });
  return { client, res };
}

/** Owner-authenticated client creates a Business Manager account directly isn't exposed over the API — Managers are created the same way executives are: none exists for managers in this app, so tests that need one insert via the DB-backed unit suite instead. Kept here only as a documented gap. */

export async function createCustomer(ownerClient, overrides = {}) {
  const res = await ownerClient.post("/api/v1/customers", {
    name: overrides.name ?? "Test Customer",
    phone: overrides.phone ?? uniquePhone(),
    email: overrides.email,
    addresses: overrides.addresses ?? [
      { line1: "1 Test Street", city: "Testville", isDefault: true },
    ],
  });
  return res;
}

/** Self-registers a CUSTOMER-role User (+ its linked Customer record) against an existing business, on a fresh client (its cookies are the customer's own session). */
export async function registerAndLoginCustomer(businessSlug, overrides = {}) {
  const client = createApiClient();
  const res = await client.post("/api/v1/auth/register-customer", {
    businessSlug,
    name: overrides.name ?? "Test Customer",
    email: overrides.email ?? uniqueEmail("customer"),
    password: overrides.password ?? TEST_PASSWORD,
    phone: overrides.phone ?? uniquePhone(),
  });
  if (res.status !== 201) {
    throw new Error(`registerAndLoginCustomer failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { client, ...res.body.data };
}

export async function createDeliveryExecutive(ownerClient, overrides = {}) {
  const email = overrides.email ?? uniqueEmail("exec");
  const password = overrides.password ?? TEST_PASSWORD;
  const res = await ownerClient.post("/api/v1/delivery-staff", {
    name: overrides.name ?? "Test Executive",
    email,
    password,
    phone: overrides.phone ?? uniquePhone(),
    employeeCode: overrides.employeeCode ?? `EMP-${next()}`,
  });
  return { res, email, password };
}

export async function createOrder(ownerClient, customerId, overrides = {}) {
  const res = await ownerClient.post("/api/v1/orders", {
    customerId,
    deliveryAddress: overrides.deliveryAddress ?? {
      line1: "1 Test Street",
      city: "Testville",
    },
    items: overrides.items ?? [{ name: "Widget", quantity: 1, unitPrice: 100 }],
    paymentMethod: overrides.paymentMethod ?? "COD",
    discount: overrides.discount ?? 0,
    ...(overrides.deliveryFee !== undefined
      ? { deliveryFee: overrides.deliveryFee }
      : {}),
  });
  return res;
}

/**
 * End-to-end fixture over real HTTP: a fresh business, a customer, an ACTIVE
 * delivery executive (already logged in on their own client), and a PENDING
 * order — everything a delivery-workflow test needs to start from.
 */
export async function buildOrderScenario(overrides = {}) {
  const owner = await registerBusiness(overrides.business);

  const customerRes = await createCustomer(owner.client, overrides.customer);
  if (customerRes.status !== 201) {
    throw new Error(`createCustomer failed: ${JSON.stringify(customerRes.body)}`);
  }
  const customer = customerRes.body.data.customer;

  const {
    res: staffRes,
    email: execEmail,
    password: execPassword,
  } = await createDeliveryExecutive(owner.client, overrides.executive);
  if (staffRes.status !== 201) {
    throw new Error(`createDeliveryExecutive failed: ${JSON.stringify(staffRes.body)}`);
  }
  const staff = staffRes.body.data.deliveryExecutive;
  const { client: executiveClient } = await loginAs(execEmail, execPassword);

  const orderRes = await createOrder(owner.client, customer.id, overrides.order);
  if (orderRes.status !== 201) {
    throw new Error(`createOrder failed: ${JSON.stringify(orderRes.body)}`);
  }
  const order = orderRes.body.data.order;

  return { owner, customer, staff, executiveClient, execEmail, execPassword, order };
}
