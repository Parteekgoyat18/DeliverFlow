import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listInvoicesQuerySchema } from "@/server/validation/invoice.validation";
import { listInvoices } from "@/server/services/invoice.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listInvoicesQuerySchema);
  const { invoices, pagination } = await listInvoices(user, query);
  return successResponse({ invoices }, { meta: { pagination } });
});
