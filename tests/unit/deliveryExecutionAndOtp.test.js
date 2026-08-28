import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../setup/db.js";
import {
  createOrderScenario,
  createTestDeliveryExecutive,
  testMeta,
} from "../setup/factories.js";
import { assignDeliveryStaff } from "@/server/services/deliveryAssignment.service";
import {
  startDelivery,
  markArrived,
  verifyDeliveryOtp,
  getMyDeliveryDetail,
} from "@/server/services/deliveryExecution.service";
import { ORDER_STATUS } from "@/server/constants/orderStatus";
import { OTP_MAX_ATTEMPTS } from "@/server/constants/otp";
import { ProofOfDelivery } from "@/server/models";

beforeEach(resetDatabase);

/** Drives a fresh order through ASSIGNED -> OUT_FOR_DELIVERY -> ARRIVED (OTP issued). */
async function driveToArrived() {
  const scenario = await createOrderScenario();
  const { owner, order, staff, executiveUser } = scenario;
  await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
  await startDelivery(executiveUser, order.id, testMeta);
  await markArrived(executiveUser, order.id, testMeta);
  return scenario;
}

async function findProofDoc(businessId, orderId) {
  const { Order } = await import("@/server/models");
  const orderDoc = await Order.findOne({ _id: orderId, businessId });
  return ProofOfDelivery.findOne({ businessId, deliveryId: orderDoc.deliveryId }).select(
    "+otp.codeHash"
  );
}

describe("deliveryExecution.service — ownership gate", () => {
  it("refuses another executive's delivery with ForbiddenError, not NotFound", async () => {
    const { owner, order, staff } = await createOrderScenario();
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    const { user: otherExecutive } = await createTestDeliveryExecutive(owner);

    await expect(startDelivery(otherExecutive, order.id, testMeta)).rejects.toMatchObject(
      {
        httpStatus: 403,
      }
    );
  });

  it("refuses an order belonging to another business with NotFoundError (existence not leaked)", async () => {
    const { order } = await createOrderScenario();
    const other = await createOrderScenario();

    await expect(
      getMyDeliveryDetail(other.executiveUser, order.id)
    ).rejects.toMatchObject({ httpStatus: 404 });
  });

  it("refuses an unassigned order the same way as another executive's order", async () => {
    const { order, executiveUser } = await createOrderScenario();
    // order.deliveryStaffId is still null — never assigned.
    await expect(startDelivery(executiveUser, order.id, testMeta)).rejects.toMatchObject({
      httpStatus: 403,
    });
  });
});

describe("deliveryExecution.service — status-skip protection", () => {
  it("refuses to start a delivery that hasn't been assigned yet (still PENDING)", async () => {
    const { order, executiveUser } = await createOrderScenario();
    await expect(startDelivery(executiveUser, order.id, testMeta)).rejects.toMatchObject({
      httpStatus: 403, // unassigned -> ownership gate rejects before the status check ever runs
    });
  });

  it("refuses to verify an OTP before the executive has arrived", async () => {
    const { owner, order, staff, executiveUser } = await createOrderScenario();
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    await startDelivery(executiveUser, order.id, testMeta);

    await expect(
      verifyDeliveryOtp(executiveUser, order.id, "123456", testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "INVALID_STATUS_TRANSITION" });
  });
});

describe("deliveryExecution.service — OTP verification", () => {
  it("issues a hashed OTP on arrival — never plaintext at rest", async () => {
    const { business, order } = await driveToArrived();
    const proof = await findProofDoc(business._id, order.id);

    expect(proof.otp.codeHash).toBeTruthy();
    expect(proof.otp.codeHash).not.toMatch(/^\d{6}$/);
  });

  it("never exposes the OTP code to the executive's own delivery-detail response", async () => {
    const { executiveUser, order } = await driveToArrived();
    const detail = await getMyDeliveryDetail(executiveUser, order.id);
    expect(detail.proofOfDelivery?.otpCode ?? null).toBeNull();
  });

  it("rejects an incorrect code and increments the attempt counter (OTP_INVALID)", async () => {
    const { business, executiveUser, order } = await driveToArrived();

    await expect(
      verifyDeliveryOtp(executiveUser, order.id, "000000", testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "OTP_INVALID" });

    const proof = await findProofDoc(business._id, order.id);
    expect(proof.otp.attempts).toBe(1);
  });

  it("locks the code out after OTP_MAX_ATTEMPTS wrong tries (OTP_LOCKED)", async () => {
    const { executiveUser, order } = await driveToArrived();

    for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
      await expect(
        verifyDeliveryOtp(executiveUser, order.id, "000000", testMeta)
      ).rejects.toMatchObject({ code: "OTP_INVALID" });
    }

    await expect(
      verifyDeliveryOtp(executiveUser, order.id, "000000", testMeta)
    ).rejects.toMatchObject({ httpStatus: 429, code: "OTP_LOCKED" });
  });

  it("rejects an expired code (OTP_EXPIRED) even if it would otherwise be correct", async () => {
    const { business, executiveUser, order } = await driveToArrived();
    const proof = await findProofDoc(business._id, order.id);
    proof.otp.expiresAt = new Date(Date.now() - 60_000);
    await proof.save();

    await expect(
      verifyDeliveryOtp(executiveUser, order.id, "123456", testMeta)
    ).rejects.toMatchObject({ httpStatus: 409, code: "OTP_EXPIRED" });
  });

  it("accepts the correct code (known via a hash the test controls) and moves the order to OTP_VERIFIED", async () => {
    const { business, executiveUser, order } = await driveToArrived();
    const { hashOtpCode } = await import("@/server/utils/otp");
    const knownCode = "424242";
    const proof = await findProofDoc(business._id, order.id);
    proof.otp.codeHash = await hashOtpCode(knownCode);
    await proof.save();

    const result = await verifyDeliveryOtp(executiveUser, order.id, knownCode, testMeta);
    expect(result.status).toBe(ORDER_STATUS.OTP_VERIFIED);
  });

  it("resend cooldown blocks a second 'mark arrived' issuance in quick succession", async () => {
    const scenario = await createOrderScenario();
    const { owner, order, staff, executiveUser } = scenario;
    await assignDeliveryStaff(owner, order.id, staff.id, testMeta);
    await startDelivery(executiveUser, order.id, testMeta);
    await markArrived(executiveUser, order.id, testMeta); // issues the first code

    await expect(markArrived(executiveUser, order.id, testMeta)).rejects.toMatchObject({
      httpStatus: 429,
      code: "OTP_RESEND_COOLDOWN",
    });
  });
});
