import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { updateCustomerSchema } from "@/server/validation/customer.validation";
import { getCustomer, updateCustomer } from "@/server/services/customer.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const customer = await getCustomer(context.user, id);
  return successResponse({ customer });
});

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_CUSTOMERS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const input = await validateBody(request, updateCustomerSchema);
  const customer = await updateCustomer(context.user, id, input, getRequestMeta(request));
  return successResponse({ customer });
});
