import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { validateBody } from "@/server/utils/validateBody";
import { validateQuery } from "@/server/utils/validateQuery";
import {
  createOrderSchema,
  listOrdersQuerySchema,
} from "@/server/validation/order.validation";
import { createOrder, listOrders } from "@/server/services/order.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listOrdersQuerySchema);
  const { orders, pagination } = await listOrders(user, query);
  return successResponse({ orders }, { meta: { pagination } });
});

export const POST = withPermission(STAFF_PERMISSION.MANAGE_ORDERS)(async (
  request,
  { user }
) => {
  const input = await validateBody(request, createOrderSchema);
  const order = await createOrder(user, input, getRequestMeta(request));
  return successResponse({ order }, { status: HTTP_STATUS.CREATED });
});
