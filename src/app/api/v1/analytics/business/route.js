import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { analyticsQuerySchema } from "@/server/validation/analytics.validation";
import { getBusinessAnalytics } from "@/server/services/analytics.service";

export const GET = withPermission(STAFF_PERMISSION.VIEW_ANALYTICS)(async (
  request,
  { user }
) => {
  const query = validateQuery(request, analyticsQuerySchema);
  const analytics = await getBusinessAnalytics(user, query);
  return successResponse(analytics);
});
