import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getPlatformDashboard } from "@/server/services/platformAdmin.service";

export const GET = withRole(ROLES.SUPER_ADMIN)(async () => {
  const dashboard = await getPlatformDashboard();
  return successResponse({ dashboard });
});
