import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getMyDeliveryDetail } from "@/server/services/deliveryExecution.service";

export const GET = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const order = await getMyDeliveryDetail(context.user, id);
  return successResponse({ order });
});
