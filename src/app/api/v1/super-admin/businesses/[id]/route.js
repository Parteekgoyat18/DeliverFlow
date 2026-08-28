import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getBusinessDetailForAdmin } from "@/server/services/platformAdmin.service";

export const GET = withRole(ROLES.SUPER_ADMIN)(async (request, context) => {
  const { id } = await context.params;
  const result = await getBusinessDetailForAdmin(id);
  return successResponse(result);
});
