import { withAuth } from "@/server/middleware/withAuth";
import { successResponse } from "@/server/utils/apiResponse";
import { markAllNotificationsRead } from "@/server/services/notification.service";

// POST, not PATCH — a bulk action across every unread notification, not a
// single-resource field update (PROGRESS.md architecture #5).
export const POST = withAuth(async (request, { user }) => {
  const result = await markAllNotificationsRead(user);
  return successResponse(result);
});
