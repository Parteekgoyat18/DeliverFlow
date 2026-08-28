import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listPlatformUsersQuerySchema } from "@/server/validation/superAdmin.validation";
import { listPlatformUsers } from "@/server/services/platformAdmin.service";

export const GET = withRole(ROLES.SUPER_ADMIN)(async (request) => {
  const query = validateQuery(request, listPlatformUsersQuerySchema);
  const { users, pagination } = await listPlatformUsers(query);
  return successResponse({ users }, { meta: { pagination } });
});
