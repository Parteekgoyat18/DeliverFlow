import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setDeliveryStaffStatusSchema } from "@/server/validation/deliveryStaff.validation";
import { setDeliveryExecutiveStatus } from "@/server/services/deliveryStaff.service";

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_DELIVERY_STAFF)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const { status } = await validateBody(request, setDeliveryStaffStatusSchema);
  const deliveryExecutive = await setDeliveryExecutiveStatus(context.user, id, status);
  return successResponse({ deliveryExecutive });
});
