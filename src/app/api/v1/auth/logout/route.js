import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { logout } from "@/server/services/auth.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

// Deliberately not gated by withAuth: logout should always succeed from the
// client's point of view (clears cookies) even if the access token already
// expired. It still invalidates the refresh token when a valid one is sent.
export const POST = asyncHandler(async (request) => {
  await logout(getRequestMeta(request));
  return successResponse({ loggedOut: true });
});
