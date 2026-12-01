import { NextResponse, type NextRequest } from "next/server";

import { logoutMarkerName, SESSION_TOKEN_PATTERN, sessionCookieName, sessionCookieOptions } from "@/server/auth/cookie";
import { checkSameOrigin } from "@/server/auth/origin";

// First line of defence for the CMS (/admin, /api/admin, /pratinjau). It is deliberately
// cheap and never trusted alone: every page, Server Action and Route Handler
// checks the session in the database again (src/server/auth/next.ts, api.ts).
//
//   1. state-changing requests must come from this site (Origin, Sec-Fetch-Site)
//   2. no well-formed session cookie → login page (pages) or 401 (API)
//   3. admin responses: strict CSP with a per-request nonce, noindex, no-store,
//      no framing
//   4. the cookie's lifetime slides with activity (the database decides validity)
//   5. after logout (logout marker) a session cookie written back by a late response
//      is ignored and deleted
//
// The public site is outside the matcher and is not touched.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function publicMediaOrigin(): string {
  const raw = process.env.R2_PUBLIC_URL?.trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? ` ${parsed.origin}` : "";
  } catch {
    return "";
  }
}

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${publicMediaOrigin()}`,
    "font-src 'self'",
    "connect-src 'self'",
    // Article previews show the same click-to-play embeds as the public site.
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.openstreetmap.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function deny(isApi: boolean, status: 401 | 403, error: string): NextResponse {
  const response = isApi
    ? NextResponse.json({ error }, { status })
    : new NextResponse(status === 403 ? "Permintaan ditolak." : "Perlu login.", { status });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname === "/api/admin" || pathname.startsWith("/api/admin/");
  const isLogin = pathname === "/admin/login";
  const safe = SAFE_METHODS.has(request.method);

  if (!safe && !checkSameOrigin(request.headers).ok) return deny(isApi, 403, "forbidden_origin");

  const cookieName = sessionCookieName();
  const rawToken = request.cookies.get(cookieName)?.value;
  // This browser logged out (src/server/auth/cookie.ts, logout marker): a session cookie that
  // a late response wrote back is ignored, and deleted on GET/HEAD responses. Never on a POST:
  // the login Server Action sets the new cookie in that same response.
  const loggedOut = request.cookies.has(logoutMarkerName());
  const token = loggedOut ? undefined : rawToken;
  const hasSessionCookie = typeof token === "string" && SESSION_TOKEN_PATTERN.test(token);
  const finish = (response: NextResponse): NextResponse => {
    if (loggedOut && rawToken !== undefined && safe) response.cookies.set(cookieName, "", sessionCookieOptions(0));
    return response;
  };

  if (!hasSessionCookie && !isLogin) {
    if (isApi || !safe) return finish(deny(isApi, 401, "unauthorized"));
    // Clone nextUrl so Next.js preserves basePath ("/sumenep") instead of
    // redirecting to the WordPress root domain ("/admin/login").
    const login = request.nextUrl.clone();
    login.pathname = "/admin/login";
    login.search = "";
    if (pathname !== "/admin") login.searchParams.set("next", pathname + search);
    return finish(NextResponse.redirect(login));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp); // Next.js reads the nonce from here

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  // Only on genuine page/API reads (never POSTs or the login page): a POST/logout clears the
  // cookie. Router prefetches never get here (see config below); the header check is a spare.
  const isPrefetch = request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch";
  if (hasSessionCookie && safe && !isLogin && !isPrefetch) response.cookies.set(cookieName, token, sessionCookieOptions());
  return finish(response);
}

// Router prefetches (<Link> in view) skip the proxy, as the Next.js CSP guide recommends.
// Next.js 16 strips the next-router-prefetch header BEFORE the proxy runs, so the proxy
// cannot recognise a prefetch itself, and every prefetch used to slide the session cookie
// again; one still in flight at logout wrote the cookie back. The matcher still sees the
// header. Prefetches are not activity, and every admin page checks the session in the
// database itself (requireAdmin), so nothing is unprotected.
// Literal values only: Next.js reads this object statically at build time.
export const config = {
  matcher: [
    {
      source: "/admin/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    "/api/admin/:path*",
    {
      source: "/pratinjau/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
