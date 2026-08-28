import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listPaymentsQuerySchema } from "@/server/validation/payment.validation";
import { getPaymentsSummary } from "@/server/services/payment.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listPaymentsQuerySchema);
  const summary = await getPaymentsSummary(user, query);
  return successResponse({ summary });
});
