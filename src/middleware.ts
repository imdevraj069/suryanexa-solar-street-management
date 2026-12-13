import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAMES } from "@/lib/constants";

function hasValidTraderCookie(request: NextRequest): boolean {
  const val = request.cookies.get(SESSION_COOKIE_NAMES.TRADER)?.value;
  return Boolean(val && !val.startsWith("mgmt:"));
}

function hasValidMgmtCookie(request: NextRequest): boolean {
  const raw = request.cookies.get(SESSION_COOKIE_NAMES.MANAGEMENT)?.value;
  if (!raw) return false;
  const decoded = decodeURIComponent(raw);
  return /^mgmt:(admin|poc|viewer):.+/.test(decoded);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasTrader = hasValidTraderCookie(request);
  const hasMgmt = hasValidMgmtCookie(request);

  if (pathname === "/") {
    const dest = hasMgmt
      ? "/management/dashboard"
      : hasTrader
      ? "/trader/dashboard"
      : "/login";
    return NextResponse.redirect(new URL(dest, request.url));
  }

  if (pathname === "/trader" || pathname.startsWith("/trader/")) {
    if (!hasTrader) {
      if (hasMgmt) {
        return NextResponse.redirect(
          new URL("/management/dashboard", request.url)
        );
      }
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname === "/management/login") {
    if (hasMgmt) {
      return NextResponse.redirect(
        new URL("/management/dashboard", request.url)
      );
    }
    return NextResponse.next();
  }

  if (pathname === "/management" || pathname.startsWith("/management/")) {
    if (!hasMgmt) {
      if (hasTrader) {
        return NextResponse.redirect(new URL("/trader/dashboard", request.url));
      }
      const mgmtLoginUrl = new URL("/management/login", request.url);
      mgmtLoginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(mgmtLoginUrl);
    }
    return NextResponse.next();
  }

  if ((pathname === "/login" || pathname === "/signup") && hasTrader) {
    return NextResponse.redirect(new URL("/trader/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/trader",
    "/trader/:path*",
    "/management",
    "/management/:path*",
  ],
};
