import { ForbiddenError } from "@/server/errors/AppError";

/**
 * The frontend never gets a say here — `user` is the DB-loaded, JWT-verified
 * user from `authenticateRequest`, so its `role` cannot be spoofed by the
 * client.
 */
export function authorizeRoles(user, ...allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError("You do not have permission to perform this action");
  }
}
