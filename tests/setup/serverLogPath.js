import path from "node:path";

// Separate files per suite (rather than one shared path) so an integration
// run and an E2E run could never clobber each other's captured OTP output
// if run concurrently in two terminals.
export const SERVER_LOG_PATH_INTEGRATION = path.resolve(
  process.cwd(),
  "tests/.tmp/server-output-integration.log"
);
export const SERVER_LOG_PATH_E2E = path.resolve(
  process.cwd(),
  "tests/.tmp/server-output-e2e.log"
);
