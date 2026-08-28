import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { assertStaffPermission } from "@/server/services/business.service";

/**
 * Staff Permissions enforcement for Business Owner/Manager routes — a drop-in
 * replacement for `withRole(ROLES.BUSINESS_OWNER, ROLES.BUSINESS_MANAGER)`
 * wherever the action is one a Business Owner can restrict for Managers
 * (server/constants/businessSettings.js's STAFF_PERMISSION keys). Owners
 * always pass (assertStaffPermission is a no-op for any non-Manager role);
 * a Manager lacking the capability gets 403.
 *
 *   export const POST = withPermission(STAFF_PERMISSION.MANAGE_ORDERS)(handler)
 */
export function withPermission(permissionKey) {
  return function (handler) {
    return withRole(
      ROLES.BUSINESS_OWNER,
      ROLES.BUSINESS_MANAGER
    )(async (request, context) => {
      await assertStaffPermission(context.user, permissionKey);
      return handler(request, context);
    });
  };
}
