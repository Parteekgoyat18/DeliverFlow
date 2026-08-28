import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setPlatformUserStatusSchema } from "@/server/validation/superAdmin.validation";
import { setPlatformUserStatus } from "@/server/services/platformAdmin.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const PATCH = withRole(ROLES.SUPER_ADMIN)(async (request, context) => {
  const { id } = await context.params;
  const { status, reason } = await validateBody(request, setPlatformUserStatusSchema);
  const user = await setPlatformUserStatus(
    context.user,
    id,
    status,
    reason,
    getRequestMeta(request)
  );
  return successResponse({ user });
});
