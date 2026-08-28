import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { retryComplaintAiAnalysis } from "@/server/services/complaint.service";

export const POST = withPermission(STAFF_PERMISSION.MANAGE_COMPLAINTS)(async (
  request,
  context
) => {
  const { id } = await context.params;
  const complaint = await retryComplaintAiAnalysis(context.user, id);
  return successResponse({ complaint });
});
