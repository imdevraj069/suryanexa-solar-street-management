import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAMES } from "@/lib/constants";

function hasValidTraderCookie(request: NextRequest): boolean {
  const val = request.cookies.get(SESSION_COOKIE_NAMES.TRADER)?.value;
  return Boolean(val && !val.startsWith("mgmt:") && !val.startsWith("vendor:"));
}

function hasValidMgmtCookie(request: NextRequest): boolean {
  const raw = request.cookies.get(SESSION_COOKIE_NAMES.MANAGEMENT)?.value;
  if (!raw) return false;
  const decoded = decodeURIComponent(raw);
  return /^mgmt:(admin|poc|viewer):.+/.test(decoded);
}

function hasValidVendorCookie(request: NextRequest): boolean {
  const raw = request.cookies.get(SESSION_COOKIE_NAMES.VENDOR)?.value;
  if (!raw) return false;
  const decoded = decodeURIComponent(raw);
  return /^vendor:.+/.test(decoded);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasTrader = hasValidTraderCookie(request);
  const hasMgmt = hasValidMgmtCookie(request);
  const hasVendor = hasValidVendorCookie(request);

  if (pathname === "/") {
    const dest = hasMgmt
      ? "/management/dashboard"
      : hasVendor
      ? "/vendor/dashboard"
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
      if (hasVendor) {
        return NextResponse.redirect(new URL("/vendor/dashboard", request.url));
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
    if (hasVendor) {
      return NextResponse.redirect(new URL("/vendor/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/management" || pathname.startsWith("/management/")) {
    if (!hasMgmt) {
      if (hasTrader) {
        return NextResponse.redirect(new URL("/trader/dashboard", request.url));
      }
      if (hasVendor) {
        return NextResponse.redirect(new URL("/vendor/dashboard", request.url));
      }
      const mgmtLoginUrl = new URL("/management/login", request.url);
      mgmtLoginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(mgmtLoginUrl);
    }
    return NextResponse.next();
  }

  if (pathname === "/vendor/login") {
    if (hasVendor) {
      return NextResponse.redirect(new URL("/vendor/dashboard", request.url));
    }
    if (hasMgmt) {
      return NextResponse.redirect(
        new URL("/management/dashboard", request.url)
      );
    }
    if (hasTrader) {
      return NextResponse.redirect(new URL("/trader/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/vendor" || pathname.startsWith("/vendor/")) {
    if (!hasVendor) {
      if (hasTrader) {
        return NextResponse.redirect(new URL("/trader/dashboard", request.url));
      }
      if (hasMgmt) {
        return NextResponse.redirect(
          new URL("/management/dashboard", request.url)
        );
      }
      const vendorLoginUrl = new URL("/vendor/login", request.url);
      vendorLoginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(vendorLoginUrl);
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
    "/vendor",
    "/vendor/:path*",
  ],
};
