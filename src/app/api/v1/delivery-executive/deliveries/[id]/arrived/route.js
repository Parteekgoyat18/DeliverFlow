import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { markArrived } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Also safe to call again while already ARRIVED — issues a fresh OTP
// without changing status, i.e. doubles as "resend code".
export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const order = await markArrived(context.user, id, getRequestMeta(request));
  return successResponse({ order });
});
