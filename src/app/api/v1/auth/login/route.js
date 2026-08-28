import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { loginSchema } from "@/server/validation/auth.validation";
import { login } from "@/server/services/auth.service";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = asyncHandler(async (request) => {
  const data = await validateBody(request, loginSchema);
  const result = await login(data, getRequestMeta(request));
  return successResponse(result);
});
