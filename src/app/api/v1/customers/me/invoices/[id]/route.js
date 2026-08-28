import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getMyInvoice } from "@/server/services/invoice.service";

export const GET = withRole(ROLES.CUSTOMER)(async (request, context) => {
  const { id } = await context.params;
  const invoice = await getMyInvoice(context.user, id);
  return successResponse({ invoice });
});
