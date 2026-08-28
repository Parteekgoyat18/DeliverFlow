import { withAuth } from "@/server/middleware/withAuth";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listNotificationsQuerySchema } from "@/server/validation/notification.validation";
import { listMyNotifications } from "@/server/services/notification.service";

// No role restriction — every role (Business Owner/Manager, Delivery
// Executive, Customer) can be a notification recipient, and this always
// returns only the caller's own notifications.
export const GET = withAuth(async (request, { user }) => {
  const query = validateQuery(request, listNotificationsQuerySchema);
  const { notifications, unreadCount, pagination } = await listMyNotifications(
    user,
    query
  );
  return successResponse({ notifications, unreadCount }, { meta: { pagination } });
});
