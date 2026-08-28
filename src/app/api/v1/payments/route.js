import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listPaymentsQuerySchema } from "@/server/validation/payment.validation";
import { listPayments } from "@/server/services/payment.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listPaymentsQuerySchema);
  const { payments, pagination } = await listPayments(user, query);
  return successResponse({ payments }, { meta: { pagination } });
});
