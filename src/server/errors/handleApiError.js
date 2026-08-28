import { AppError } from "@/server/errors/AppError";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { errorResponse } from "@/server/utils/apiResponse";
import { connectToDatabase } from "@/server/config/db";
import { ErrorLog } from "@/server/models";

/**
 * Feeds Platform Health's "Recent errors" (Super Admin). Only genuinely
 * unexpected failures reach here (AppError subclasses — validation,
 * not-found, forbidden, etc. — are normal operation and return below
 * without ever calling this). Best-effort and awaited-but-never-throwing:
 * if the DB itself is what's down, that's presumably already reflected in
 * the original error being handled, and logging it must never mask that
 * original response.
 */
async function logUnexpectedError(error, request) {
  try {
    await connectToDatabase();
    await ErrorLog.create({
      message: String(error?.message ?? "Unknown error").slice(0, 2000),
      stack: typeof error?.stack === "string" ? error.stack.slice(0, 4000) : undefined,
      method: request?.method,
      path: request ? new URL(request.url).pathname : undefined,
      statusCode: HTTP_STATUS.INTERNAL_ERROR,
    });
  } catch {
    // Never let logging failure interfere with the actual error response.
  }
}

export async function handleApiError(error, request) {
  if (error instanceof AppError) {
    return errorResponse({
      httpStatus: error.httpStatus,
      code: error.code,
      message: error.message,
      details: error.details,
    });
  }

  console.error(error);
  await logUnexpectedError(error, request);

  return errorResponse({
    httpStatus: HTTP_STATUS.INTERNAL_ERROR,
    code: "INTERNAL_ERROR",
    message:
      process.env.NODE_ENV === "development" ? error.message : "Something went wrong",
  });
}
