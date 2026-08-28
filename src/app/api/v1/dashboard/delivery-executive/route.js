import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getDeliveryExecutiveDashboard } from "@/server/services/dashboard.service";

export const GET = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, { user }) => {
  const dashboard = await getDeliveryExecutiveDashboard(user);
  return successResponse(dashboard);
});
