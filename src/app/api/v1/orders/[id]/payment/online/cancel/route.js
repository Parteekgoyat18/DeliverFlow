import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { cancelOnlinePayment } from "@/server/services/payment.service";

export const POST = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const order = await cancelOnlinePayment(context.user, id);
  return successResponse({ order });
});
