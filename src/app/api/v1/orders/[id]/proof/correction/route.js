import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { correctProofOfDeliverySchema } from "@/server/validation/order.validation";
import { correctProofOfDelivery } from "@/server/services/order.service";

export const POST = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const body = await validateBody(request, correctProofOfDeliverySchema);
  const order = await correctProofOfDelivery(context.user, id, body);
  return successResponse({ order });
});
