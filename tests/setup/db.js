import mongoose from "mongoose";
import { connectToDatabase } from "@/server/config/db";
// Importing the model index registers every schema before any test tries to
// touch `mongoose.connection.collections` (Mongoose only knows about a
// collection once its model has been required somewhere).
import "@/server/models";

export async function connectTestDb() {
  return connectToDatabase();
}

/**
 * Wipes every collection's documents (not the collections/indexes
 * themselves) so each unit test file starts from a clean slate on the one
 * shared in-memory replica set — cheap, since this is real MongoDB, not a
 * mock, and the whole point of unit-testing service functions is exercising
 * real query/transaction behavior (e.g. tenantScope, unique indexes).
 */
export async function resetDatabase() {
  await connectTestDb();
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) =>
      collection.deleteMany({})
    )
  );
}
