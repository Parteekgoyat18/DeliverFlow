import { SignJWT } from "jose";

// Mints tokens by hand, bypassing src/server/utils/jwt.js entirely — the
// point of these security tests is to prove the SERVER independently
// verifies signature + expiry + claims, not to reuse app code that might
// share a bug with what it's supposed to be testing.
const accessSecret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET);

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

/** Mirrors signAccessToken's exact claim shape (sub/role/businessId), signed with the REAL secret. */
export async function signAccessTokenRaw({
  sub,
  role,
  businessId,
  expiresAtSeconds = nowSeconds() + 900,
  secret = accessSecret,
}) {
  return new SignJWT({ role, businessId: businessId ? String(businessId) : null })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(sub))
    .setIssuedAt()
    .setExpirationTime(expiresAtSeconds)
    .sign(secret);
}

export function secondsAgo(seconds) {
  return nowSeconds() - seconds;
}

export function secondsFromNow(seconds) {
  return nowSeconds() + seconds;
}
