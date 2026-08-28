import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateOrderSettingsSchema } from "@/server/validation/business.validation";
import { updateOrderSettings } from "@/server/services/business.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Owner-only, same reasoning as /businesses/me/profile.
export const PATCH = withRole(ROLES.BUSINESS_OWNER)(async (request, { user }) => {
  const input = await validateBody(request, updateOrderSettingsSchema);
  const orderSettings = await updateOrderSettings(user, input, getRequestMeta(request));
  return successResponse({ orderSettings });
});
