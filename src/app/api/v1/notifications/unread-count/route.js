import { withAuth } from "@/server/middleware/withAuth";
import { successResponse } from "@/server/utils/apiResponse";
import { getUnreadNotificationCount } from "@/server/services/notification.service";

// A lightweight, dedicated endpoint for the notification bell's polling
// (mirrors the Delivery Executive dashboard's own polling pattern) — a full
// GET /notifications list would be wasteful to poll every ~20s just for a
// badge count.
export const GET = withAuth(async (request, { user }) => {
  const result = await getUnreadNotificationCount(user);
  return successResponse(result);
});
