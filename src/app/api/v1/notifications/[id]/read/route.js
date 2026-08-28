import { withAuth } from "@/server/middleware/withAuth";
import { successResponse } from "@/server/utils/apiResponse";
import { markNotificationRead } from "@/server/services/notification.service";

// PATCH, not POST — this is a partial field update (isRead), not a
// non-CRUD action (PROGRESS.md architecture #5).
export const PATCH = withAuth(async (request, context) => {
  const { id } = await context.params;
  const notification = await markNotificationRead(context.user, id);
  return successResponse({ notification });
});
