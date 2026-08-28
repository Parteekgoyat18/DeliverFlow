import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { assignDeliveryStaffSchema } from "@/server/validation/order.validation";
import { assignDeliveryStaff } from "@/server/services/deliveryAssignment.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// POST, not PATCH — a non-CRUD action on the order sub-resource, same
// convention as /orders/:id/status (PROGRESS.md architecture #5). Covers
// both first assignment (PENDING order) and reassignment (ASSIGNED order) —
// assignDeliveryStaff decides which based on the order's current status.
export const POST = withPermission(STAFF_PERMISSION.ASSIGN_DELIVERIES)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const { deliveryStaffId } = await validateBody(request, assignDeliveryStaffSchema);
  const order = await assignDeliveryStaff(
    context.user,
    id,
    deliveryStaffId,
    getRequestMeta(request)
  );
  return successResponse({ order });
});
