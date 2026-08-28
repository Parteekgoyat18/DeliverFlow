import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";
import { validateBody } from "@/server/utils/validateBody";
import { registerCustomerSchema } from "@/server/validation/auth.validation";
import { registerCustomer } from "@/server/services/auth.service";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { getRequestMeta } from "@/server/utils/requestMeta";

export const POST = asyncHandler(async (request) => {
  const data = await validateBody(request, registerCustomerSchema);
  const result = await registerCustomer(data, getRequestMeta(request));
  return successResponse(result, { status: HTTP_STATUS.CREATED });
});
