import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { retryDeliverySchema } from "@/server/validation/order.validation";
import { retryDelivery } from "@/server/services/deliveryAssignment.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// POST, not PATCH — a non-CRUD action on the order sub-resource, same
// convention as /orders/:id/status and /orders/:id/assign (PROGRESS.md
// architecture #5). Covers both "schedule retry" (same executive) and
// "reassign delivery executive" (a different one) — retryDelivery decides
// based on whether deliveryStaffId is supplied.
export const POST = withPermission(STAFF_PERMISSION.ASSIGN_DELIVERIES)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const input = await validateBody(request, retryDeliverySchema);
  const order = await retryDelivery(context.user, id, input, getRequestMeta(request));
  return successResponse({ order });
});
