import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setDeliveryStaffAvailabilitySchema } from "@/server/validation/deliveryStaff.validation";
import { setDeliveryExecutiveAvailability } from "@/server/services/deliveryStaff.service";

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_DELIVERY_STAFF)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const { availability } = await validateBody(
    request,
    setDeliveryStaffAvailabilitySchema
  );
  const deliveryExecutive = await setDeliveryExecutiveAvailability(
    context.user,
    id,
    availability
  );
  return successResponse({ deliveryExecutive });
});
