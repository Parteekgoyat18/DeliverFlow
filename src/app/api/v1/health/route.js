import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
import { asyncHandler } from "@/server/utils/asyncHandler";
import { successResponse } from "@/server/utils/apiResponse";

export const GET = asyncHandler(async () => {
  await connectToDatabase();

  return successResponse({
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "connecting",
    timestamp: new Date().toISOString(),
  });
});
