import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import { OTP_LENGTH } from "@/server/constants/otp";
import { env } from "@/server/config/env";

const MIN = 10 ** (OTP_LENGTH - 1);
const MAX = 10 ** OTP_LENGTH - 1;

export function generateOtpCode() {
  return String(randomInt(MIN, MAX + 1));
}

export function hashOtpCode(code) {
  return bcrypt.hash(code, env.BCRYPT_SALT_ROUNDS);
}

export function compareOtpCode(code, hash) {
  return bcrypt.compare(code, hash);
}
