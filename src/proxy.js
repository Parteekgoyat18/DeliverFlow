import { NextResponse } from "next/server";
import { verifyAccessToken } from "@/server/utils/jwt";
import { ACCESS_TOKEN_COOKIE } from "@/server/constants/cookies";
// Plain constants object, no DB/model import — safe to use here (see the
// no-Mongoose comment below).
import { ROLES } from "@/server/constants/roles";

// Optimistic, edge-of-request auth guard: fast redirect based on the JWT's
// signature/expiry only (no DB hit). The real, authoritative check still
// happens per-request in withAuth/authenticateRequest against the DB — this
// is purely to avoid flashing protected UI before the client can redirect.
const PUBLIC_PATHS = new Set(["/", "/login", "/register"]);

// Deliberately no Mongoose/model imports here — proxy.js must stay DB-free
// (see jwt.js's own comment). Only reads the `role` claim already embedded
// in the verified JWT (server/utils/jwt.js's signAccessToken).
async function getSessionRole(request) {
  const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return null;
  try {
    const payload = await verifyAccessToken(token);
    return payload.role ?? null;
  } catch {
    return null;
  }
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.has(pathname);
  const role = await getSessionRole(request);
  const authenticated = role !== null;

  if (!isPublic && !authenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isPublic && authenticated) {
    // Authenticated users don't need the marketing page or the login/
    // register forms — send them straight to their dashboard.
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Defense in depth for the Security requirement that a normal Business
  // Owner (or any other non-Super-Admin role) must never reach Super Admin
  // functionality by manually entering a URL — the authoritative check is
  // still server-side (withRole(ROLES.SUPER_ADMIN) on every /api/v1/super-
  // admin/* route, plus RequireAuth's client-side roles gate), this just
  // avoids even flashing the page shell first.
  if (
    !isPublic &&
    authenticated &&
    pathname.startsWith("/super-admin") &&
    role !== ROLES.SUPER_ADMIN
  ) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
