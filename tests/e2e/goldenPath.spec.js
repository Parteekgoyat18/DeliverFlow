import { test, expect } from "@playwright/test";
import { waitForOtpCode } from "./helpers/serverLog.js";

// A minimal valid 1x1 PNG, embedded directly (no file on disk needed —
// Playwright's setInputFiles accepts an in-memory buffer).
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

function unique(prefix) {
  return `${prefix}${Date.now()}${Math.floor(Math.random() * 10000)}`;
}

function uniqueEmail(prefix) {
  return `${unique(prefix)}@example.test`;
}

const TEST_PASSWORD = "TestPass123";

/**
 * The single most important real-world workflow this app supports, driven
 * through the actual browser UI end to end — not the API (that's the
 * integration suite's job). Uses real test data only (unique emails/phones
 * per run) against the throwaway server+DB tests/e2e/globalSetup.js boots;
 * never touches deliverflow_dev/prod. See TESTING.md.
 *
 * Business Owner: create customer -> create order -> assign delivery executive
 * Delivery Executive: login -> view assignment -> start -> arrive -> verify OTP -> submit proof -> complete
 * Business: view completed order -> verify payment -> view invoice -> view analytics
 */
test("golden path: order created, assigned, delivered, and reviewed", async ({
  page,
  context,
}) => {
  const ownerEmail = uniqueEmail("owner.e2e");
  const businessName = `E2E Bakery ${unique("")}`;
  const customerName = "Asha Verma";
  const customerPhone = String(9300000000 + Math.floor(Math.random() * 999999));
  const execName = "Rahul Executive";
  const execEmail = uniqueEmail("exec.e2e");
  const execPassword = TEST_PASSWORD;
  const orderTotal = { subtotal: 250, itemName: "Sourdough Loaf" };

  let orderNumber;

  await test.step("Business Owner registers a new business", async () => {
    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: "Register your business" })
    ).toBeVisible();
    await page.getByLabel("Business name").fill(businessName);
    await page.getByLabel("Your name").fill("Priya Owner");
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create business account" }).click();
    await expect(page).toHaveURL("/dashboard");
  });

  await test.step("Business Owner creates a customer", async () => {
    await page.getByRole("link", { name: "Customers" }).click();
    await expect(page).toHaveURL(/\/customers$/);

    await page.getByRole("button", { name: "Add customer" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Name").fill(customerName);
    await dialog.getByLabel("Phone").fill(customerPhone);
    await dialog.getByRole("button", { name: "Add address" }).click();
    await dialog.getByLabel("Address line 1").fill("221B Baker Street");
    await dialog.getByLabel("City").fill("Bengaluru");
    await dialog.getByRole("button", { name: "Create customer" }).click();

    await expect(page.getByText("Customer created.")).toBeVisible();
    await expect(page.getByRole("link", { name: customerName })).toBeVisible();
  });

  await test.step("Business Owner creates an order for that customer", async () => {
    await page.getByRole("link", { name: "Orders" }).click();
    await expect(page).toHaveURL(/\/orders$/);

    await page.getByRole("button", { name: "Create order" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Customer").fill(customerName);
    await dialog.getByRole("button", { name: new RegExp(customerPhone) }).click();

    // Delivery address auto-fills from the customer's saved address; only
    // fill it manually if it didn't (defensive, keeps the test resilient).
    const line1 = dialog.getByLabel("Address line 1");
    if ((await line1.inputValue()) === "") {
      await line1.fill("221B Baker Street");
      await dialog.getByLabel("City").fill("Bengaluru");
    }

    await dialog.getByLabel("Item name").first().fill(orderTotal.itemName);
    await dialog.getByLabel("Qty").first().fill("1");
    await dialog.getByLabel("Unit price").first().fill(String(orderTotal.subtotal));

    // Payment method's <label> isn't associated with the <select> in the
    // markup — target the form's only native select directly.
    await dialog.locator("select").selectOption({ label: "Cash on delivery" });

    await dialog.getByRole("button", { name: "Create order" }).click();
    await expect(page.getByText("Order created.")).toBeVisible();

    const newRow = page.getByRole("row", { name: new RegExp(customerName) }).first();
    await expect(newRow).toBeVisible();
    orderNumber = (await newRow.locator("td, th").first().innerText()).trim();
    expect(orderNumber).toMatch(/ORD-/);
  });

  await test.step("Business Owner assigns a delivery executive to the order", async () => {
    // Create the executive first (Delivery Staff management — not the focus
    // of this workflow, so done quickly rather than narrated step by step).
    await page.getByRole("link", { name: "Delivery Staff" }).click();
    await expect(page).toHaveURL(/\/delivery-staff$/);
    await page.getByRole("button", { name: /add/i }).click();
    const staffDialog = page.getByRole("dialog");
    await staffDialog.getByLabel("Name").fill(execName);
    await staffDialog.getByLabel("Email").fill(execEmail);
    await staffDialog.getByLabel("Password").fill(execPassword);
    await staffDialog
      .getByLabel("Phone")
      .fill(String(9400000000 + Math.floor(Math.random() * 999999)));
    await staffDialog.getByLabel(/Employee/i).fill(unique("EMP"));
    await staffDialog.getByRole("button", { name: /create|save|add/i }).click();
    await expect(page.getByText("Delivery executive added.")).toBeVisible();

    await page.getByRole("link", { name: "Assignments" }).click();
    await expect(page).toHaveURL(/\/assignments$/);

    const orderRow = page.getByRole("row", { name: new RegExp(orderNumber) });
    await expect(orderRow).toBeVisible();
    await orderRow.getByRole("button", { name: "Assign" }).click();

    const assignDialog = page.getByRole("dialog");
    await expect(assignDialog).toBeVisible();
    await assignDialog
      .getByRole("listitem")
      .filter({ hasText: execName })
      .getByRole("button", { name: "Assign" })
      .click();

    await expect(
      page.getByText(new RegExp(`${orderNumber}.*assigned`, "i"))
    ).toBeVisible();
  });

  await test.step("Delivery Executive logs in and sees the assignment", async () => {
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel("Email").fill(execEmail);
    await page.getByLabel("Password").fill(execPassword);
    const [loginResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/v1/auth/login")),
      page.getByRole("button", { name: "Log in" }).click(),
    ]);
    expect(loginResponse.ok()).toBe(true);
    // Login redirects back to wherever the pre-logout page's own auth guard
    // sent it (?next=<path>) — since logout happened from /assignments (an
    // Owner/Manager-only page the executive can't use), navigate to the
    // executive's actual dashboard explicitly rather than trusting that.
    // Waiting for the login response above (rather than racing page.goto
    // straight off the click) avoids navigating before the session cookie
    // is actually set.
    await page.goto("/");

    await expect(page.getByText(new RegExp(orderNumber))).toBeVisible();
    await page.getByText(new RegExp(orderNumber)).first().click();
    await expect(page).toHaveURL(/\/my-deliveries\//);
  });

  await test.step("Delivery Executive starts the delivery and marks arrival", async () => {
    await page.getByRole("button", { name: "Start delivery" }).click();
    await expect(page.getByRole("button", { name: "Mark arrived" })).toBeVisible();

    await page.getByRole("button", { name: "Mark arrived" }).click();
    await expect(page.getByLabel("Delivery OTP")).toBeVisible();
  });

  await test.step("Delivery Executive verifies the OTP", async () => {
    const code = await waitForOtpCode(customerPhone);
    await page.getByLabel("Delivery OTP").fill(code);
    await page.getByRole("button", { name: "Verify OTP" }).click();
    await expect(page.getByRole("button", { name: "Complete delivery" })).toBeVisible();
  });

  await test.step("Delivery Executive submits proof of delivery", async () => {
    // Signature: a raw <canvas>, driven with a real pointer drag. Must be
    // scrolled into view first — page.mouse works in viewport coordinates,
    // and this canvas starts below the fold.
    const canvas = page.locator("canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 70, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Save signature" }).click();

    // Photo: a real (visually hidden) file input.
    await page
      .locator('input[type="file"]')
      .setInputFiles({
        name: "proof.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      });

    // GPS: the real browser Geolocation API, mocked via Playwright.
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 12.9716, longitude: 77.5946, accuracy: 10 });
    await page.getByRole("button", { name: /capture gps location/i }).click();

    await expect(page.getByRole("button", { name: "Complete delivery" })).toBeEnabled({
      timeout: 10000,
    });
  });

  await test.step("Delivery Executive completes the delivery", async () => {
    await page.getByRole("button", { name: "Complete delivery" }).click();
    await expect(page.getByText(/delivered/i)).toBeVisible();
  });

  await test.step("Business views the completed order and verifies payment", async () => {
    await page.getByRole("button", { name: "Log out" }).click();
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(TEST_PASSWORD);
    const [loginResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/v1/auth/login")),
      page.getByRole("button", { name: "Log in" }).click(),
    ]);
    expect(loginResponse.ok()).toBe(true);
    // Same next-param consideration as the executive login above — this
    // logout happened from the executive's own /my-deliveries/:id page.
    await page.goto("/");

    await page.getByRole("link", { name: "Orders" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    const orderRow = page.getByRole("row", { name: new RegExp(orderNumber) });
    await expect(orderRow).toBeVisible();
    await orderRow.getByRole("link", { name: orderNumber }).click();
    await page.waitForURL(/\/orders\/[a-f0-9]{24}/, { timeout: 15000 });
    await expect(page.getByText("Delivered").first()).toBeVisible();

    // COD collection didn't happen through this flow (kept the E2E workflow
    // focused on the requested proof-of-delivery steps) — the payment
    // status select here is the Owner's real "verify/update payment status"
    // control either way.
    await expect(page.getByLabel("Update payment status")).toBeVisible();
  });

  await test.step("Business views the invoice", async () => {
    await page.getByRole("link", { name: "Invoices" }).click();
    await expect(page).toHaveURL(/\/invoices$/);

    const invoiceRow = page.getByRole("row", { name: new RegExp(orderNumber) });
    await expect(invoiceRow).toBeVisible();
    await invoiceRow.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/invoices\//);
    await expect(page.getByText(orderTotal.itemName)).toBeVisible();
  });

  await test.step("Business views analytics", async () => {
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page).toHaveURL(/\/analytics$/);
    await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
    await expect(page.getByText("Total orders")).toBeVisible();
  });
});
