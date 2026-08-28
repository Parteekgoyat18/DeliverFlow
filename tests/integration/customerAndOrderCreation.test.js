import { describe, expect, it } from "vitest";
import {
  registerBusiness,
  createCustomer,
  createOrder,
  uniquePhone,
} from "./helpers/scenarios.js";

describe("POST /api/v1/customers", () => {
  it("creates a customer with a default address", async () => {
    const owner = await registerBusiness();
    const res = await createCustomer(owner.client, { name: "Asha Rao" });

    expect(res.status).toBe(201);
    expect(res.body.data.customer.name).toBe("Asha Rao");
    expect(res.body.data.customer.status).toBe("ACTIVE");
    expect(res.body.data.customer.addresses[0].isDefault).toBe(true);
  });

  it("rejects a duplicate phone number within the same business (409)", async () => {
    const owner = await registerBusiness();
    const phone = uniquePhone();
    await createCustomer(owner.client, { phone });
    const dupe = await createCustomer(owner.client, { phone });

    expect(dupe.status).toBe(409);
  });

  it("allows the SAME phone number to be reused across two different businesses", async () => {
    const ownerA = await registerBusiness();
    const ownerB = await registerBusiness();
    const phone = uniquePhone();

    const resA = await createCustomer(ownerA.client, { phone });
    const resB = await createCustomer(ownerB.client, { phone });

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
  });

  it("rejects an invalid payload with 400 VALIDATION_ERROR (name too short)", async () => {
    const owner = await registerBusiness();
    const res = await owner.client.post("/api/v1/customers", {
      name: "A",
      phone: uniquePhone(),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /api/v1/orders", () => {
  it("creates an order with correct amount math and a sequential order number", async () => {
    const owner = await registerBusiness();
    const customerRes = await createCustomer(owner.client);
    const customerId = customerRes.body.data.customer.id;

    const res = await createOrder(owner.client, customerId, {
      items: [
        { name: "Bread", quantity: 2, unitPrice: 50 },
        { name: "Butter", quantity: 1, unitPrice: 80 },
      ],
      deliveryFee: 20,
      discount: 10,
    });

    expect(res.status).toBe(201);
    const order = res.body.data.order;
    expect(order.subtotal).toBe(180); // 2*50 + 1*80
    expect(order.deliveryFee).toBe(20);
    expect(order.discount).toBe(10);
    expect(order.totalAmount).toBe(190); // 180 + 20 - 10
    expect(order.status).toBe("PENDING");
    expect(order.orderNumber).toMatch(/^ORD-\d{5}$/);
  });

  it("two orders in the same business get sequential order numbers", async () => {
    const owner = await registerBusiness();
    const customerRes = await createCustomer(owner.client);
    const customerId = customerRes.body.data.customer.id;

    const first = await createOrder(owner.client, customerId);
    const second = await createOrder(owner.client, customerId);

    const firstNum = Number(first.body.data.order.orderNumber.split("-")[1]);
    const secondNum = Number(second.body.data.order.orderNumber.split("-")[1]);
    expect(secondNum).toBe(firstNum + 1);
  });

  it("rejects an empty items array (400)", async () => {
    const owner = await registerBusiness();
    const customerRes = await createCustomer(owner.client);
    const res = await createOrder(owner.client, customerRes.body.data.customer.id, {
      items: [],
    });
    expect(res.status).toBe(400);
  });

  it("rejects a discount that exceeds subtotal + deliveryFee (400)", async () => {
    const owner = await registerBusiness();
    const customerRes = await createCustomer(owner.client);
    const res = await createOrder(owner.client, customerRes.body.data.customer.id, {
      items: [{ name: "Item", quantity: 1, unitPrice: 100 }],
      deliveryFee: 0,
      discount: 1000,
    });
    expect(res.status).toBe(400);
  });

  it("rejects an unknown customerId with 404 (no cross-collection existence leak)", async () => {
    const owner = await registerBusiness();
    const res = await createOrder(owner.client, "111111111111111111111111");
    expect(res.status).toBe(404);
  });

  it("lists orders with search-by-order-number and status filtering", async () => {
    const owner = await registerBusiness();
    const customerRes = await createCustomer(owner.client);
    const created = await createOrder(owner.client, customerRes.body.data.customer.id);
    const orderNumber = created.body.data.order.orderNumber;

    const searchRes = await owner.client.get(
      `/api/v1/orders?search=${encodeURIComponent(orderNumber)}`
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.orders).toHaveLength(1);
    expect(searchRes.body.data.orders[0].orderNumber).toBe(orderNumber);

    const filteredOutRes = await owner.client.get("/api/v1/orders?status=DELIVERED");
    expect(
      filteredOutRes.body.data.orders.find((o) => o.orderNumber === orderNumber)
    ).toBeUndefined();
  });
});
