import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getBusinessForUser } from "@/server/services/business.service";

// Exists mainly to demonstrate/verify tenant isolation: a Business Owner
// from Business A requesting Business B's id here must get 404, never
// Business B's data — see getBusinessForUser.
export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER,
  ROLES.SUPER_ADMIN
)(async (request, context) => {
  const { id } = await context.params;
  const business = await getBusinessForUser(context.user, id);
  return successResponse({ business });
});
