import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listCustomerOrdersQuerySchema } from "@/server/validation/customer.validation";
import { getCustomerOrderHistory } from "@/server/services/customer.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const query = validateQuery(request, listCustomerOrdersQuerySchema);
  const { orders, pagination } = await getCustomerOrderHistory(context.user, id, query);
  return successResponse({ orders }, { meta: { pagination } });
});
