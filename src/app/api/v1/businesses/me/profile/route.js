import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateBusinessProfileSchema } from "@/server/validation/business.validation";
import { updateBusinessProfile } from "@/server/services/business.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Owner-only — Business Profile is an Owner-level setting (this feature's
// explicit "do not allow a Manager to modify Owner-level settings"
// requirement), so this deliberately does NOT accept BUSINESS_MANAGER, unlike
// nearly every other management route in this app.
export const PATCH = withRole(ROLES.BUSINESS_OWNER)(async (request, { user }) => {
  const input = await validateBody(request, updateBusinessProfileSchema);
  const profile = await updateBusinessProfile(user, input, getRequestMeta(request));
  return successResponse({ profile });
});
