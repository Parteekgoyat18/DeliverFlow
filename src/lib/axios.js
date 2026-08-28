import axios from "axios";

/**
 * Shared Axios instance for all client-side API calls.
 * Same-origin relative baseURL — the frontend and backend are one Next.js
 * app, so no CORS setup is needed. withCredentials stays on so the
 * httpOnly auth cookies (added in Phase 1) are sent automatically.
 */
export const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Requests to these endpoints never trigger a silent-refresh retry (refresh
// has nothing to refresh from, login/register 401s mean bad credentials,
// not an expired session).
const NO_REFRESH_RETRY = [
  "/auth/refresh",
  "/auth/login",
  "/auth/register-business",
  "/auth/register-customer",
  "/auth/logout",
];
// /auth/me also skips the "session expired" broadcast: its caller
// (AuthContext's bootstrap check) already handles a failed session locally,
// and firing the event here would show "your session expired" on a visitor
// who was simply never logged in.
const NO_EXPIRED_EVENT = ["/auth/me", ...NO_REFRESH_RETRY];

let refreshPromise = null;
function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = api.post("/auth/refresh").finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const status = error.response?.status;
    const originalRequest = error.config || {};
    const url = originalRequest.url || "";
    const skipRetry = NO_REFRESH_RETRY.some((endpoint) => url.includes(endpoint));
    const skipExpiredEvent = NO_EXPIRED_EVENT.some((endpoint) => url.includes(endpoint));

    if (status === 401 && !skipRetry && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        await refreshAccessToken();
        return api(originalRequest);
      } catch {
        if (!skipExpiredEvent && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("auth:expired"));
        }
      }
    } else if (status === 401 && !skipExpiredEvent && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }

    const envelope = error.response?.data;
    if (envelope?.error) {
      return Promise.reject(envelope.error);
    }
    return Promise.reject({
      code: "NETWORK_ERROR",
      message: error.message || "Unable to reach the server.",
    });
  }
);

export default api;
