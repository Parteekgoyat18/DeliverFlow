import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setBusinessStatusSchema } from "@/server/validation/superAdmin.validation";
import { setBusinessActiveStatus } from "@/server/services/platformAdmin.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const PATCH = withRole(ROLES.SUPER_ADMIN)(async (request, context) => {
  const { id } = await context.params;
  const { status, reason } = await validateBody(request, setBusinessStatusSchema);
  const business = await setBusinessActiveStatus(
    context.user,
    id,
    status,
    reason,
    getRequestMeta(request)
  );
  return successResponse({ business });
});
