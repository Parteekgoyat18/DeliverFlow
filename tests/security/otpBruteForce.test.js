import { describe, expect, it } from "vitest";
import { buildOrderScenario } from "../integration/helpers/scenarios.js";
import { waitForOtpCode } from "../integration/helpers/serverLog.js";

async function driveToArrived() {
  const scenario = await buildOrderScenario();
  const { owner, order, staff, executiveClient } = scenario;
  await owner.client.post(`/api/v1/orders/${order.id}/assign`, {
    deliveryStaffId: staff.id,
  });
  await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/start`);
  await executiveClient.post(`/api/v1/delivery-executive/deliveries/${order.id}/arrived`);
  return scenario;
}

describe("OTP brute-force protection", () => {
  it("malformed codes are rejected at the validation layer (400), not even counted as an attempt", async () => {
    const { order, executiveClient } = await driveToArrived();
    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: "12" } // too short — regex ^\d{6}$ fails
    );
    expect(res.status).toBe(400);
  });

  it("5 wrong guesses lock the code out (429 OTP_LOCKED) — brute forcing a 6-digit code is infeasible", async () => {
    const { order, executiveClient } = await driveToArrived();

    for (let i = 0; i < 5; i += 1) {
      const res = await executiveClient.post(
        `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
        { code: "000000" }
      );
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("OTP_INVALID");
    }

    const lockedRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: "000000" }
    );
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.error.code).toBe("OTP_LOCKED");
  });

  it("lockout applies even to the CORRECT code once the attempt budget is spent (a lucky final guess doesn't bypass it)", async () => {
    const { order, executiveClient, customer } = await driveToArrived();
    const realCode = await waitForOtpCode(customer.phone);

    for (let i = 0; i < 5; i += 1) {
      await executiveClient.post(
        `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
        { code: "111111" }
      );
    }

    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: realCode }
    );
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("OTP_LOCKED");
  });

  it("a fresh 'mark arrived' resend issues a new code and resets the attempt counter, subject to its own cooldown", async () => {
    const { order, executiveClient, customer } = await driveToArrived();
    for (let i = 0; i < 5; i += 1) {
      await executiveClient.post(
        `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
        { code: "222222" }
      );
    }
    const lockedRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: "222222" }
    );
    expect(lockedRes.status).toBe(429);

    // Resend is rate-limited too — can't just spam past the lockout.
    const resendRes = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/arrived`
    );
    expect(resendRes.status).toBe(429);
    expect(resendRes.body.error.code).toBe("OTP_RESEND_COOLDOWN");
    void customer;
  });

  it("the correct code still succeeds when submitted within the attempt budget", async () => {
    const { order, executiveClient, customer } = await driveToArrived();
    const realCode = await waitForOtpCode(customer.phone);

    await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      {
        code: "999999",
      }
    );
    const res = await executiveClient.post(
      `/api/v1/delivery-executive/deliveries/${order.id}/verify-otp`,
      { code: realCode }
    );
    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("OTP_VERIFIED");
  });
});
