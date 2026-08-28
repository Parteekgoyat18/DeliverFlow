import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listBusinessesQuerySchema } from "@/server/validation/superAdmin.validation";
import { listBusinessesForAdmin } from "@/server/services/platformAdmin.service";

export const GET = withRole(ROLES.SUPER_ADMIN)(async (request) => {
  const query = validateQuery(request, listBusinessesQuerySchema);
  const { businesses, pagination } = await listBusinessesForAdmin(query);
  return successResponse({ businesses }, { meta: { pagination } });
});
