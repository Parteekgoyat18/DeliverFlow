// A tiny fetch + manual cookie-jar client — deliberately not a library
// (supertest/playwright-request), matching this codebase's own established
// integration-testing pattern (PROGRESS.md: "scripted smoke test (Node
// native fetch, per-session cookie jars) against a live dev server"). Each
// createApiClient() call is one independent "browser session," so a test can
// hold several logged-in identities (owner, manager, executive, a second
// business) at once without them leaking cookies into each other.

const BASE_URL = process.env.BASE_URL;

if (!BASE_URL) {
  throw new Error(
    "BASE_URL is not set — apiClient.js must only be imported from a test file " +
      "running under vitest.integration.config.js (its setupFiles load it)."
  );
}

export function createApiClient() {
  const cookies = new Map();

  function cookieHeader() {
    return [...cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  function applySetCookies(res) {
    const setCookies =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const pair = raw.split(";")[0];
      const eqIndex = pair.indexOf("=");
      if (eqIndex === -1) continue;
      const name = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      if (value === "") {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
  }

  async function request(method, urlPath, { body, headers = {}, rawBody } = {}) {
    const hasJsonBody = body !== undefined;
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      method,
      headers: {
        ...(hasJsonBody ? { "Content-Type": "application/json" } : {}),
        ...(cookieHeader() ? { Cookie: cookieHeader() } : {}),
        ...headers,
      },
      body:
        rawBody !== undefined ? rawBody : hasJsonBody ? JSON.stringify(body) : undefined,
    });
    applySetCookies(res);
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, body: json, headers: res.headers };
  }

  return {
    get: (urlPath, opts) => request("GET", urlPath, opts),
    post: (urlPath, body, opts = {}) => request("POST", urlPath, { ...opts, body }),
    patch: (urlPath, body, opts = {}) => request("PATCH", urlPath, { ...opts, body }),
    delete: (urlPath, opts) => request("DELETE", urlPath, opts),
    /** For endpoints that need a raw (non-JSON) body, e.g. the Razorpay webhook's raw-bytes signature check. */
    postRaw: (urlPath, rawBody, opts = {}) =>
      request("POST", urlPath, { ...opts, rawBody }),
    getCookie: (name) => cookies.get(name),
    setCookie: (name, value) => cookies.set(name, value),
    hasCookie: (name) => cookies.has(name),
    clearCookies: () => cookies.clear(),
  };
}

export { BASE_URL };
