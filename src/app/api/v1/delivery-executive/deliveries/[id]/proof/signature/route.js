import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { captureProofSignatureSchema } from "@/server/validation/deliveryExecution.validation";
import { captureDeliverySignature } from "@/server/services/deliveryExecution.service";

export const POST = withRole(ROLES.DELIVERY_EXECUTIVE)(async (request, context) => {
  const { id } = await context.params;
  const body = await validateBody(request, captureProofSignatureSchema);
  const order = await captureDeliverySignature(context.user, id, body);
  return successResponse({ order });
});
