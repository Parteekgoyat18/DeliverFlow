import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listMyDeliveriesQuerySchema } from "@/server/validation/deliveryExecution.validation";
import { listMyDeliveries } from "@/server/services/deliveryExecution.service";

export const GET = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, { user }) => {
  const query = validateQuery(request, listMyDeliveriesQuerySchema);
  const { deliveries, pagination } = await listMyDeliveries(user, query);
  return successResponse({ deliveries }, { meta: { pagination } });
});
