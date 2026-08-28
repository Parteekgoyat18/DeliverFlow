import { withAuth } from "@/server/middleware/withAuth";
import { authorizeRoles } from "@/server/middleware/authorizeRoles";

/**
 * Reusable role-gate for Route Handlers:
 *   export const GET = withRole(ROLES.BUSINESS_OWNER)(async (request, { user }) => { ... })
 */
export function withRole(...allowedRoles) {
  return function (handler) {
    return withAuth(async (request, context) => {
      authorizeRoles(context.user, ...allowedRoles);
      return handler(request, context);
    });
  };
}
