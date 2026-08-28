import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getDeliveryExecutivePerformanceMetrics } from "@/server/services/deliveryStaff.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const metrics = await getDeliveryExecutivePerformanceMetrics(context.user, id);
  return successResponse({ metrics });
});
