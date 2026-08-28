import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { verifyDeliveryOtpSchema } from "@/server/validation/deliveryExecution.validation";
import { verifyDeliveryOtp } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const { code } = await validateBody(request, verifyDeliveryOtpSchema);
  const order = await verifyDeliveryOtp(context.user, id, code, getRequestMeta(request));
  return successResponse({ order });
});
