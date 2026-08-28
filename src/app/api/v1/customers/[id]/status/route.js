import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setCustomerStatusSchema } from "@/server/validation/customer.validation";
import { setCustomerStatus } from "@/server/services/customer.service";

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_CUSTOMERS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const { status } = await validateBody(request, setCustomerStatusSchema);
  const customer = await setCustomerStatus(context.user, id, status);
  return successResponse({ customer });
});
