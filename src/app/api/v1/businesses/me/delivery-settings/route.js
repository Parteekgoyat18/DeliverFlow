import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateDeliverySettingsSchema } from "@/server/validation/business.validation";
import { updateDeliverySettings } from "@/server/services/business.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Owner-only, same reasoning as /businesses/me/profile.
export const PATCH = withRole(ROLES.BUSINESS_OWNER)(async (request, { user }) => {
  const input = await validateBody(request, updateDeliverySettingsSchema);
  const deliverySettings = await updateDeliverySettings(
    user,
    input,
    getRequestMeta(request)
  );
  return successResponse({ deliverySettings });
});
