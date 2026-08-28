import fs from "node:fs";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The app has no real SMS provider wired up for local dev/test (Twilio is
 * unimplemented — see .env.example) — OTP dispatch (notification.service.js)
 * falls back to `console.log("[DEV SMS] to <phone>: ... OTP is <code>...")`.
 * Tests tail the live server's captured stdout (see globalSetup.integration.js
 * / tests/e2e/globalSetup.js) to recover the code a real SMS gateway would
 * have delivered. Returns the MOST RECENT match, so a "resend" naturally
 * picks up the fresh code.
 */
export async function waitForOtpCodeInLog(
  logPath,
  phone,
  { timeoutMs = 15000, intervalMs = 250 } = {}
) {
  const pattern = new RegExp(
    `\\[DEV SMS\\] to ${escapeRegex(phone)}: Your DeliverFlow delivery OTP is (\\d{6})`,
    "g"
  );
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(logPath)) {
      const content = fs.readFileSync(logPath, "utf8");
      const matches = [...content.matchAll(pattern)];
      if (matches.length > 0) {
        return matches.at(-1)[1];
      }
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out waiting for a DEV SMS OTP to phone ${phone}`);
}
