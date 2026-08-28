import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { completeDelivery } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const order = await completeDelivery(context.user, id, getRequestMeta(request));
  return successResponse({ order });
});
