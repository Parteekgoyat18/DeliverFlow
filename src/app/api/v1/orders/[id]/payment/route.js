import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updatePaymentStatusSchema } from "@/server/validation/order.validation";
import { updateOrderPaymentStatus } from "@/server/services/order.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_PAYMENTS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const { status } = await validateBody(request, updatePaymentStatusSchema);
  const order = await updateOrderPaymentStatus(
    context.user,
    id,
    status,
    getRequestMeta(request)
  );
  return successResponse({ order });
});
