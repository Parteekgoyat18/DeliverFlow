import { SignJWT, jwtVerify } from "jose";
import { env } from "@/server/config/env";

// Deliberately no Mongoose/model imports here — proxy.js (edge/optimistic
// auth guard) imports this module and must stay DB-free.
const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(env.JWT_REFRESH_SECRET);

export async function signAccessToken({ sub, role, businessId }) {
  return new SignJWT({ role, businessId: businessId ? String(businessId) : null })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(sub))
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
    .sign(accessSecret);
}

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, accessSecret, { algorithms: ["HS256"] });
  return payload;
}

export async function signRefreshToken({ sub, tokenVersion }) {
  return new SignJWT({ tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(sub))
    .setIssuedAt()
    .setExpirationTime(env.JWT_REFRESH_EXPIRES_IN)
    .sign(refreshSecret);
}

export async function verifyRefreshToken(token) {
  const { payload } = await jwtVerify(token, refreshSecret, { algorithms: ["HS256"] });
  return payload;
}
