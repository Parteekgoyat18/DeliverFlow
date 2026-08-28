import fs from "node:fs";
import path from "node:path";

// Cross-process handoff for env vars discovered at runtime (e.g. the random
// port mongodb-memory-server picks). globalSetup runs once in Vitest's main
// process before any worker/fork starts; writing to disk here and reading it
// back from a `setupFiles` entry is the one mechanism that works regardless
// of which pool (threads/forks) Vitest uses to run the actual test files.
const TMP_DIR = path.resolve(process.cwd(), "tests/.tmp");

function envFilePath(name) {
  return path.join(TMP_DIR, `${name}.json`);
}

export function writeEnvFile(name, values) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.writeFileSync(envFilePath(name), JSON.stringify(values, null, 2));
}

export function readEnvFile(name) {
  return JSON.parse(fs.readFileSync(envFilePath(name), "utf8"));
}

/** Synchronously loads a previously-written env file into process.env. */
export function applyEnvFile(name) {
  const values = readEnvFile(name);
  for (const [key, value] of Object.entries(values)) {
    process.env[key] = String(value);
  }
  return values;
}
