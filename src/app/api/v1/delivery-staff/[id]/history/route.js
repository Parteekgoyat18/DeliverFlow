import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listDeliveryHistoryQuerySchema } from "@/server/validation/deliveryStaff.validation";
import { getDeliveryExecutiveHistory } from "@/server/services/deliveryStaff.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const query = validateQuery(request, listDeliveryHistoryQuerySchema);
  const { history, pagination } = await getDeliveryExecutiveHistory(
    context.user,
    id,
    query
  );
  return successResponse({ history }, { meta: { pagination } });
});
