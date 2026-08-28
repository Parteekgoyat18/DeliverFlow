import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { validateBody } from "@/server/utils/validateBody";
import { validateQuery } from "@/server/utils/validateQuery";
import {
  createCustomerSchema,
  listCustomersQuerySchema,
} from "@/server/validation/customer.validation";
import { createCustomer, listCustomers } from "@/server/services/customer.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listCustomersQuerySchema);
  const { customers, pagination } = await listCustomers(user, query);
  return successResponse({ customers }, { meta: { pagination } });
});

export const POST = withPermission(STAFF_PERMISSION.MANAGE_CUSTOMERS)(async (
  request,
  { user }
) => {
  const input = await validateBody(request, createCustomerSchema);
  const customer = await createCustomer(user, input, getRequestMeta(request));
  return successResponse({ customer }, { status: HTTP_STATUS.CREATED });
});
