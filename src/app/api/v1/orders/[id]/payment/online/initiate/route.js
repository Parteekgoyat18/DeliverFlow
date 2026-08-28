import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { initiateOnlinePayment } from "@/server/services/payment.service";

export const POST = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const checkout = await initiateOnlinePayment(context.user, id);
  return successResponse({ checkout });
});
