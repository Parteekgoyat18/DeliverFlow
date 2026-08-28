import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { reportDeliveryFailureSchema } from "@/server/validation/deliveryExecution.validation";
import { reportDeliveryFailure } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const input = await validateBody(request, reportDeliveryFailureSchema);
  const order = await reportDeliveryFailure(
    context.user,
    id,
    input,
    getRequestMeta(request)
  );
  return successResponse({ order });
});
