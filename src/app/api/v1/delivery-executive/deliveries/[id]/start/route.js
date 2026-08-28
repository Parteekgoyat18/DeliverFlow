import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { startDelivery } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// POST, not PATCH — a state-machine action, not a field update
// (PROGRESS.md architecture #5: non-CRUD actions are sub-resources).
export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const order = await startDelivery(context.user, id, getRequestMeta(request));
  return successResponse({ order });
});
