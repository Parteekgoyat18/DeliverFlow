import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { verifyOnlinePaymentSchema } from "@/server/validation/payment.validation";
import { verifyOnlinePayment } from "@/server/services/payment.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// The backend verification step (task hard requirement: verification must
// happen on the backend, never trusting the frontend's own claim of
// success) — see payment.service.js's verifyOnlinePayment for the two
// independent checks this performs before marking the payment PAID.
export const POST = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, context) => {
  const { id } = await context.params;
  const body = await validateBody(request, verifyOnlinePaymentSchema);
  const order = await verifyOnlinePayment(context.user, id, body, getRequestMeta(request));
  return successResponse({ order });
});
