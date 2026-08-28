import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { writeEnvFile } from "./envFile.js";
import { buildTestEnv } from "./testEnvValues.js";
import { SERVER_LOG_PATH_INTEGRATION as SERVER_LOG_PATH } from "./serverLogPath.js";

const PORT = 3399;
const BASE_URL = `http://localhost:${PORT}`;
const HEALTH_URL = `${BASE_URL}/api/v1/health`;

function nextBinPath() {
  const repoRoot = process.cwd();
  return path.join(
    repoRoot,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next"
  );
}

async function waitForServer(url, { timeoutMs = 90000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not accepting connections yet — keep polling.
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

/** Kills the whole `next dev` process tree, not just the immediate PID (it spawns children). */
function killProcessTree(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.killed) {
      resolve();
      return;
    }
    if (process.platform === "win32") {
      const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
      killer.on("close", () => resolve());
      killer.on("error", () => resolve());
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        // already gone
      }
      resolve();
    }
  });
}

/**
 * Vitest globalSetup for the "integration" project (also reused conceptually
 * by tests/security/**, which run against this same server): boots a real
 * `next dev` server against a throwaway in-memory MongoDB, exactly the way
 * this codebase's own prior manual smoke tests did (PROGRESS.md — "scripted
 * smoke test against a live dev server"), just formalized into an automated
 * suite. Never touches deliverflow_dev/prod — a fresh in-memory database is
 * created per test run and destroyed on teardown.
 */
export default async function setup() {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri("deliverflow_integration_test");

  const testEnv = buildTestEnv({ MONGODB_URI: uri, NEXT_PUBLIC_APP_URL: BASE_URL });
  writeEnvFile("integration-env", { ...testEnv, BASE_URL });

  // Truncated fresh each run. The app has no real SMS/email provider
  // configured in tests (Twilio is unimplemented, per .env.example) — OTPs
  // and other customer notifications are console-logged as "[DEV SMS] ..."
  // (notification.service.js). Writing the dev server's stdout/stderr to a
  // file lets integration/E2E test files (running in a different process
  // than this globalSetup) read those codes back out — see
  // tests/integration/helpers/serverLog.js.
  fs.mkdirSync(path.dirname(SERVER_LOG_PATH), { recursive: true });
  fs.writeFileSync(SERVER_LOG_PATH, "");
  const logStream = fs.createWriteStream(SERVER_LOG_PATH, { flags: "a" });

  const serverProcess = spawn(nextBinPath(), ["dev", "-p", String(PORT)], {
    cwd: process.cwd(),
    // NEXT_TEST_DIST_DIR (see next.config.mjs) puts this instance's dev-
    // server lock, build cache, etc. in an isolated directory so it can run
    // alongside a real `next dev` the user has open for manual testing.
    env: { ...process.env, ...testEnv, NEXT_TEST_DIST_DIR: ".next-test-integration" },
    stdio: "pipe",
    detached: process.platform !== "win32",
    // Windows can't execute a `.cmd` shim directly via spawn() without a
    // shell (throws EINVAL) — `next.cmd` is a batch file, not a native exe.
    shell: process.platform === "win32",
  });

  let serverOutput = "";
  const captureOutput = (chunk) => {
    serverOutput += chunk.toString();
    logStream.write(chunk);
  };
  serverProcess.stdout?.on("data", captureOutput);
  serverProcess.stderr?.on("data", captureOutput);

  let serverExitedEarly = false;
  serverProcess.once("exit", () => {
    serverExitedEarly = true;
  });

  try {
    await waitForServer(HEALTH_URL);
  } catch (error) {
    console.error(
      "Next.js test server failed to become healthy.\n--- server output ---\n" +
        serverOutput +
        "\n----------------------"
    );
    await killProcessTree(serverProcess);
    await replSet.stop();
    throw error;
  }

  if (serverExitedEarly) {
    console.error("Next.js test server exited during startup.\n" + serverOutput);
    await replSet.stop();
    throw new Error("Next.js test server exited during startup");
  }

  return async function teardown() {
    await killProcessTree(serverProcess);
    logStream.close();
    await replSet.stop();
  };
}
