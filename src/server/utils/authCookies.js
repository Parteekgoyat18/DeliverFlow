import { cookies } from "next/headers";
import { env } from "@/server/config/env";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/server/constants/cookies";

function parseDurationToSeconds(input) {
  const match = /^(\d+)\s*(s|m|h|d)$/.exec(String(input).trim());
  if (!match) throw new Error(`Unsupported duration format: ${input}`);
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return Number(match[1]) * multipliers[match[2]];
}

const baseCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
};

export async function setAuthCookies({ accessToken, refreshToken }) {
  const store = await cookies();

  store.set(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseCookieOptions,
    maxAge: parseDurationToSeconds(env.JWT_ACCESS_EXPIRES_IN),
  });
  store.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...baseCookieOptions,
    maxAge: parseDurationToSeconds(env.JWT_REFRESH_EXPIRES_IN),
  });
}

export async function clearAuthCookies() {
  const store = await cookies();
  // `.delete(name)` issues a Set-Cookie with default attributes, which the
  // browser treats as a DIFFERENT cookie from one set with an explicit
  // `domain` (COOKIE_DOMAIN) — it wouldn't actually clear it. Reusing the
  // same options with maxAge: 0 guarantees a match.
  store.set(ACCESS_TOKEN_COOKIE, "", { ...baseCookieOptions, maxAge: 0 });
  store.set(REFRESH_TOKEN_COOKIE, "", { ...baseCookieOptions, maxAge: 0 });
}

export async function getRefreshTokenFromCookies() {
  const store = await cookies();
  return store.get(REFRESH_TOKEN_COOKIE)?.value;
}
