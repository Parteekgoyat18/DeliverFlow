import { withRole } from "@/server/middleware/withRole";
import { withPermission } from "@/server/middleware/withPermission";
import { ROLES } from "@/server/constants/roles";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { validateBody } from "@/server/utils/validateBody";
import { validateQuery } from "@/server/utils/validateQuery";
import {
  createComplaintSchema,
  listComplaintsQuerySchema,
} from "@/server/validation/complaint.validation";
import { createComplaint, listComplaints } from "@/server/services/complaint.service";

export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const query = validateQuery(request, listComplaintsQuerySchema);
  const { complaints, pagination } = await listComplaints(user, query);
  return successResponse({ complaints }, { meta: { pagination } });
});

export const POST = withPermission(STAFF_PERMISSION.MANAGE_COMPLAINTS)(async (
  request,
  { user }
) => {
  const input = await validateBody(request, createComplaintSchema);
  const complaint = await createComplaint(user, input);
  return successResponse({ complaint }, { status: HTTP_STATUS.CREATED });
});
