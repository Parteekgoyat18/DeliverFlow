import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { validateBody } from "@/server/utils/validateBody";
import { validateQuery } from "@/server/utils/validateQuery";
import {
  createDeliveryStaffSchema,
  listDeliveryStaffQuerySchema,
} from "@/server/validation/deliveryStaff.validation";
import {
  createDeliveryExecutive,
  listDeliveryExecutives,
} from "@/server/services/deliveryStaff.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listDeliveryStaffQuerySchema);
  const { deliveryExecutives, pagination } = await listDeliveryExecutives(user, query);
  return successResponse({ deliveryExecutives }, { meta: { pagination } });
});

export const POST = withPermission(STAFF_PERMISSION.MANAGE_DELIVERY_STAFF)(async (
  request,
  { user }
) => {
  const input = await validateBody(request, createDeliveryStaffSchema);
  const deliveryExecutive = await createDeliveryExecutive(
    user,
    input,
    getRequestMeta(request)
  );
  return successResponse({ deliveryExecutive }, { status: HTTP_STATUS.CREATED });
});
