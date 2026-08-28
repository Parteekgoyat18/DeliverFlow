import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateStaffPermissionsSchema } from "@/server/validation/business.validation";
import { updateStaffPermissions } from "@/server/services/business.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Owner-only — a Manager granting/revoking their own (or another Manager's)
// capabilities would defeat the entire point of this feature.
export const PATCH = withRole(ROLES.BUSINESS_OWNER)(async (request, { user }) => {
  const input = await validateBody(request, updateStaffPermissionsSchema);
  const staffPermissions = await updateStaffPermissions(
    user,
    input,
    getRequestMeta(request)
  );
  return successResponse({ staffPermissions });
});
