import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { setComplaintStatusSchema } from "@/server/validation/complaint.validation";
import { setComplaintStatus } from "@/server/services/complaint.service";

export const PATCH = withPermission(STAFF_PERMISSION.MANAGE_COMPLAINTS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const input = await validateBody(request, setComplaintStatusSchema);
  const complaint = await setComplaintStatus(context.user, id, input);
  return successResponse({ complaint });
});
