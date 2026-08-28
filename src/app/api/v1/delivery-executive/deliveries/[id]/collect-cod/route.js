import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { collectCodSchema } from "@/server/validation/payment.validation";
import { collectCodPayment } from "@/server/services/deliveryExecution.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const { collectedAmount } = await validateBody(request, collectCodSchema);
  const order = await collectCodPayment(
    context.user,
    id,
    { collectedAmount },
    getRequestMeta(request)
  );
  return successResponse({ order });
});
