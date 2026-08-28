import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { changeOrderStatusSchema } from "@/server/validation/order.validation";
import { changeOrderStatus } from "@/server/services/orderStateMachine.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// POST, not PATCH — this is a non-CRUD state-machine action, not a partial
// field update (PROGRESS.md architecture #5: actions are sub-resources).
export const POST = withPermission(STAFF_PERMISSION.MANAGE_ORDERS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const input = await validateBody(request, changeOrderStatusSchema);
  const order = await changeOrderStatus(context.user, id, input, getRequestMeta(request));
  return successResponse({ order });
});
