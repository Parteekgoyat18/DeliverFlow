import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { registerBusinessSchema } from "@/server/validation/auth.validation";
import { registerBusinessOwner } from "@/server/services/auth.service";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = asyncHandler(async (request) => {
  const data = await validateBody(request, registerBusinessSchema);
  const result = await registerBusinessOwner(data, getRequestMeta(request));
  return successResponse(result, { status: HTTP_STATUS.CREATED });
});
