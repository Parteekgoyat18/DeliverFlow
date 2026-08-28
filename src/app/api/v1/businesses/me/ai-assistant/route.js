import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { opsAiAssistantRequestSchema } from "@/server/validation/opsAiAssistant.validation";
import { converseOpsAssistant } from "@/server/services/opsAiAssistant.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Same base gate as GET /orders, /customers, /delivery-staff — any Owner or
// Manager can talk to the assistant at all; the finer-grained
// STAFF_PERMISSION checks (MANAGE_ORDERS, ASSIGN_DELIVERIES, VIEW_ANALYTICS)
// happen per-tool inside converseOpsAssistant, since tool execution bypasses
// this route's own middleware chain entirely.
export const POST = withRole(ROLES.BUSINESS_OWNER, ROLES.BUSINESS_MANAGER)(async (request, { user }) => {
  const input = await validateBody(request, opsAiAssistantRequestSchema);
  const result = await converseOpsAssistant(user, input, getRequestMeta(request));
  return successResponse(result);
});
