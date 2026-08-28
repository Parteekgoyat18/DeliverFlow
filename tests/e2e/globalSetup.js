import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { writeEnvFile } from "../setup/envFile.js";
import { buildTestEnv } from "../setup/testEnvValues.js";
import { SERVER_LOG_PATH_E2E as SERVER_LOG_PATH } from "../setup/serverLogPath.js";

const PORT = 3499;
export const E2E_BASE_URL = `http://localhost:${PORT}`;
const HEALTH_URL = `${E2E_BASE_URL}/api/v1/health`;
const DIST_DIR = ".next-test-e2e";

function nextBinPath() {
  return path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next"
  );
}

function waitForServer(url, { timeoutMs = 90000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  return (async function poll() {
    while (Date.now() < deadline) {
      try {
        const res = await fetch(url);
        if (res.ok) return;
      } catch {
        // not up yet
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
  })();
}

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

function runToCompletion(command, args, { env, logStream }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      env,
      stdio: "pipe",
      shell: process.platform === "win32",
    });
    let output = "";
    child.stdout?.on("data", (chunk) => {
      output += chunk.toString();
      logStream.write(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      output += chunk.toString();
      logStream.write(chunk);
    });
    child.on("close", (code) => {
      if (code === 0) resolve(output);
      else
        reject(
          new Error(`${command} ${args.join(" ")} exited with code ${code}\n${output}`)
        );
    });
  });
}

/**
 * Playwright globalSetup. Builds and runs a real PRODUCTION build
 * (`next build` + `next start`), not `next dev` — a single long E2E journey
 * touches dozens of distinct routes exactly once each, and dev mode's
 * on-demand-per-route Turbopack compilation (each first visit costs
 * anywhere from ~1s to 5s+) made the run flaky/slow enough to occasionally
 * stall past a generous timeout. A production build pays that cost once,
 * up front, in this setup step instead of unpredictably mid-test.
 *
 * Same isolated-server principles as tests/setup/globalSetup.integration.js:
 * in-memory MongoDB, its own dist dir (so it can coexist with a real
 * `next dev` the user has open), its own port. Managed directly here rather
 * than via Playwright's built-in `webServer` option so the build step and
 * the health-check/teardown logic stay in one place.
 */
export default async function globalSetup() {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri("deliverflow_e2e_test");

  const testEnv = buildTestEnv({ MONGODB_URI: uri, NEXT_PUBLIC_APP_URL: E2E_BASE_URL });
  writeEnvFile("e2e-env", { ...testEnv, BASE_URL: E2E_BASE_URL });

  fs.mkdirSync(path.dirname(SERVER_LOG_PATH), { recursive: true });
  fs.writeFileSync(SERVER_LOG_PATH, "");
  const logStream = fs.createWriteStream(SERVER_LOG_PATH, { flags: "a" });

  const buildEnv = { ...process.env, ...testEnv, NEXT_TEST_DIST_DIR: DIST_DIR };

  await runToCompletion(nextBinPath(), ["build"], { env: buildEnv, logStream }).catch(
    async (error) => {
      await replSet.stop();
      throw error;
    }
  );

  const serverProcess = spawn(nextBinPath(), ["start", "-p", String(PORT)], {
    cwd: process.cwd(),
    env: buildEnv,
    stdio: "pipe",
    detached: process.platform !== "win32",
    shell: process.platform === "win32",
  });

  let serverOutput = "";
  serverProcess.stdout?.on("data", (chunk) => {
    serverOutput += chunk.toString();
    logStream.write(chunk);
  });
  serverProcess.stderr?.on("data", (chunk) => {
    serverOutput += chunk.toString();
    logStream.write(chunk);
  });

  try {
    await waitForServer(HEALTH_URL);
  } catch (error) {
    console.error("E2E Next.js server failed to become healthy.\n" + serverOutput);
    await killProcessTree(serverProcess);
    await replSet.stop();
    throw error;
  }

  // Playwright treats a function returned from globalSetup as globalTeardown.
  return async function globalTeardown() {
    await killProcessTree(serverProcess);
    logStream.close();
    await replSet.stop();
  };
}
