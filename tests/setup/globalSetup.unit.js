import { MongoMemoryReplSet } from "mongodb-memory-server";
import { writeEnvFile } from "./envFile.js";
import { buildTestEnv } from "./testEnvValues.js";

/**
 * Vitest globalSetup for the "unit" project. Boots a real, ephemeral,
 * in-memory MongoDB replica set (single node — enough for `mongoose`
 * transactions, which `withOptionalTransaction` requires a replica set for)
 * so unit tests exercise the real Mongoose models/services against a real
 * database engine, never a hand-rolled mock, and never touch
 * deliverflow_dev/prod. Torn down when the whole run finishes.
 */
export default async function setup() {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri("deliverflow_unit_test");

  writeEnvFile("unit-env", buildTestEnv({ MONGODB_URI: uri }));

  return async function teardown() {
    await replSet.stop();
  };
}
