import { connectToDatabase } from "@/server/config/db";
import { UnauthorizedError } from "@/server/errors/AppError";
import { User, Business } from "@/server/models";
import { verifyAccessToken } from "@/server/utils/jwt";
import { ACCESS_TOKEN_COOKIE } from "@/server/constants/cookies";

/**
 * Layer 1 of auth: verifies the JWT and loads the real user from the DB
 * (not just trusting the token payload) so a deactivated/deleted user is
 * rejected even with a still-valid signature.
 */
export async function authenticateRequest(request) {
  const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) {
    throw new UnauthorizedError("Authentication required");
  }

  let payload;
  try {
    payload = await verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError("Invalid or expired session");
  }

  await connectToDatabase();
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Invalid or expired session");
  }

  // A Super Admin-suspended business (platformAdmin.service.js's
  // setBusinessActiveStatus, the only writer of Business.isActive) cuts off
  // every one of its users immediately, even on an already-issued access
  // token — same "flip a flag, re-check it on every request" enforcement as
  // the user.isActive check just above.
  if (user.businessId) {
    const business = await Business.findById(user.businessId).select("isActive");
    if (!business || !business.isActive) {
      throw new UnauthorizedError("This business account has been suspended");
    }
  }

  return user;
}
