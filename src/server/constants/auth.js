// Login attempt throttling (auth.service.js's `login`). Applied per-account
// (keyed on the matched User document), not per-IP/global — this is an
// application-level backstop against password guessing. It does not replace
// platform-level protection against distributed/IP-rotating abuse (see
// DEPLOYMENT.md's hosting notes on Vercel's Attack Challenge Mode/WAF).
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MINUTES = 15;
