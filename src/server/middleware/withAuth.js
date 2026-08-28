import { asyncHandler } from "@/server/utils/asyncHandler";
import { authenticateRequest } from "@/server/middleware/authenticate";

/**
 * Wraps a Route Handler so it only runs for an authenticated request, and
 * makes the loaded user available to the handler via `context.user`.
 */
export function withAuth(handler) {
  return asyncHandler(async (request, context) => {
    const user = await authenticateRequest(request);
    return handler(request, { ...context, user });
  });
}
