import { SERVER_LOG_PATH_E2E } from "../../setup/serverLogPath.js";
import { waitForOtpCodeInLog } from "../../setup/otpLogReader.js";

export function waitForOtpCode(phone, opts) {
  return waitForOtpCodeInLog(SERVER_LOG_PATH_E2E, phone, opts);
}
