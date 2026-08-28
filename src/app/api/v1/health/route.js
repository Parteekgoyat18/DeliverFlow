import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { HTTP_STATUS } from "@/server/constants/httpStatus";
import { successResponse, errorResponse } from "@/server/utils/apiResponse";

/**
 * Uptime-monitor target (Vercel health check, an external pinger, etc.) —
 * deliberately public (no withAuth) and deliberately thin: only "is the app
 * up" and "can it reach the database" are reported, never version numbers,
 * stack traces, or connection strings. Not wrapped in asyncHandler — a DB
 * outage should read as a clear 503 "db down" here, not the generic 500
 * "Something went wrong" every other route falls back to.
 */
export async function GET() {
  try {
    await connectToDatabase();
  } catch {
    return errorResponse({
      httpStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
      code: "DB_UNAVAILABLE",
      message: "Database connection failed",
    });
  }

  return successResponse({
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "connecting",
    timestamp: new Date().toISOString(),
  });
}
