export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
// 5 wrong tries makes 10^-6-odds brute forcing negligible while still
// leaving headroom for genuine mistypes; exceeding this locks the code
// until a fresh one is issued (see deliveryExecution.service.js).
export const OTP_MAX_ATTEMPTS = 5;
// Minimum time between successive OTP issuances for the same delivery, so
// "mark arrived" can't be spammed to endlessly re-notify the customer.
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
