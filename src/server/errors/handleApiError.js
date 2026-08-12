import { AppError } from "@/server/errors/AppError";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { errorResponse } from "@/server/utils/apiResponse";

export function handleApiError(error) {
  if (error instanceof AppError) {
    return errorResponse({
      httpStatus: error.httpStatus,
      code: error.code,
      message: error.message,
      details: error.details,
    });
  }

  console.error(error);

  return errorResponse({
    httpStatus: HTTP_STATUS.INTERNAL_ERROR,
    code: "INTERNAL_ERROR",
    message:
      process.env.NODE_ENV === "development" ? error.message : "Something went wrong",
  });
}
