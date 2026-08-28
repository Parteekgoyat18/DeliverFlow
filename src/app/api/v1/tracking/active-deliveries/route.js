import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { listActiveDeliveryLocations } from "@/server/services/tracking.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const deliveries = await listActiveDeliveryLocations(user);
  return successResponse({ deliveries });
});
