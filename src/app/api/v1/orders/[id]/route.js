import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getOrder } from "@/server/services/order.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const order = await getOrder(context.user, id);
  return successResponse({ order });
});
