import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateLocationSchema } from "@/server/validation/tracking.validation";
import { updateMyLocation } from "@/server/services/tracking.service";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, { user }) => {
  const body = await validateBody(request, updateLocationSchema);
  const result = await updateMyLocation(user, body);
  return successResponse(result);
});
