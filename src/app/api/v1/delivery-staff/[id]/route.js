import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateDeliveryStaffSchema } from "@/server/validation/deliveryStaff.validation";
import {
  getDeliveryExecutive,
  updateDeliveryExecutive,
} from "@/server/services/deliveryStaff.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const deliveryExecutive = await getDeliveryExecutive(context.user, id);
  return successResponse({ deliveryExecutive });
});

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_DELIVERY_STAFF)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const input = await validateBody(request, updateDeliveryStaffSchema);
  const deliveryExecutive = await updateDeliveryExecutive(context.user, id, input);
  return successResponse({ deliveryExecutive });
});
