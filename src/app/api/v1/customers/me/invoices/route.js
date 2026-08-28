import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listMyInvoicesQuerySchema } from "@/server/validation/invoice.validation";
import { listMyInvoices } from "@/server/services/invoice.service";

export const GET = withRole(ROLES.CUSTOMER)(async (request, { user }) => {
  const query = validateQuery(request, listMyInvoicesQuerySchema);
  const { invoices, pagination } = await listMyInvoices(user, query);
  return successResponse({ invoices }, { meta: { pagination } });
});
