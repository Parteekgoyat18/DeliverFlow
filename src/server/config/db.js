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
      .connect(env.MONGODB_URI, {
        bufferCommands: false,
        maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
      })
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

/**
 * Transactions require a replica set (or mongos) — a standalone `mongod`,
 * common in local dev, rejects them outright. Detected once via `hello`
 * and cached, rather than pattern-matching the driver's error message
 * (which varies: "not a replica set", "does not support retryable
 * writes", etc., depending on which operation fails first).
 */
async function supportsTransactions() {
  if (cache.supportsTransactions === undefined) {
    try {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      cache.supportsTransactions = Boolean(hello.setName) || hello.msg === "isdbgrid";
    } catch {
      cache.supportsTransactions = false;
    }
  }
  return cache.supportsTransactions;
}

/**
 * Runs `fn` inside a Mongo transaction when the connection supports one
 * (replica set / Atlas). Local dev often runs a standalone `mongod`, which
 * doesn't — in that case we fall back to running `fn` without a session.
 * Callers that write multiple related documents must still handle the
 * no-session case defensively (e.g. deleting a partially-created parent
 * document if a later insert fails).
 */
export async function withOptionalTransaction(fn) {
  await connectToDatabase();

  if (!(await supportsTransactions())) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
