/**
 * IP address + User-Agent for audit logging — the only place either is read
 * anywhere in this codebase. `x-forwarded-for` can carry a comma-separated
 * proxy chain (client, proxy1, proxy2, ...); the first entry is the
 * original client. Next.js Route Handlers get the raw Request object
 * directly as the first handler argument, so this reads straight off it
 * rather than the `headers()` server function used nowhere else here.
 */
export function getRequestMeta(request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor
    ? forwardedFor.split(",")[0].trim()
    : request.headers.get("x-real-ip");
  const userAgent = request.headers.get("user-agent");
  return { ipAddress: ipAddress || null, userAgent: userAgent || null };
}
