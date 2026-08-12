import mongoose from "mongoose";
import { env } from "@/server/config/env";

// Cached across hot reloads (dev) and serverless invocations (prod) to avoid
// exhausting MongoDB Atlas connection limits by reconnecting on every request.
const globalForMongoose = globalThis;

if (!globalForMongoose.__mongooseConnection) {
  globalForMongoose.__mongooseConnection = { conn: null, promise: null };
}

const cache = globalForMongoose.__mongooseConnection;

export async function connectToDatabase() {
  if (cache.conn) return cache.conn;

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(env.MONGODB_URI, { bufferCommands: false })
      .then((mongooseInstance) => mongooseInstance);
  }

  try {
    cache.conn = await cache.promise;
  } catch (error) {
    cache.promise = null;
    throw error;
  }

  return cache.conn;
}
