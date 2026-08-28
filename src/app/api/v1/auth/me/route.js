import { withAuth } from "@/server/middleware/withAuth";
import { successResponse } from "@/server/utils/apiResponse";
import { getCurrentSession } from "@/server/services/auth.service";

export const GET = withAuth(async (request, { user }) => {
  const result = await getCurrentSession(user);
  return successResponse(result);
});
