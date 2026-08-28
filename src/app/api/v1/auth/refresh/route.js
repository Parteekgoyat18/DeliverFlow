import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { refreshSession } from "@/server/services/auth.service";

export const POST = asyncHandler(async () => {
  const result = await refreshSession();
  return successResponse(result);
});
