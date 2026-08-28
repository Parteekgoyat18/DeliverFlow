import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { aiAssistantRequestSchema } from "@/server/validation/aiAssistant.validation";
import { converseOrderAssistant } from "@/server/services/aiOrderAssistant.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = withRole(ROLES.CUSTOMER)(async (request, { user }) => {
  const input = await validateBody(request, aiAssistantRequestSchema);
  const result = await converseOrderAssistant(user, input, getRequestMeta(request));
  return successResponse(result);
});
