import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getMyTrackingStatus } from "@/server/services/tracking.service";

export const GET = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, { user }) => {
  const status = await getMyTrackingStatus(user);
  return successResponse(status);
});
