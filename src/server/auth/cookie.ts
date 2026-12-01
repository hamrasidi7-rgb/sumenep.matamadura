// Session cookie settings. Shared by src/proxy.ts and the server code, so it
// imports nothing from Node or Next.
//
// Production: __Secure-sumenep_admin with Path=/sumenep and no Domain (host-only).
// Because the app runs under matamaduranews.com/sumenep alongside WordPress at /,
// scoping Path to /sumenep guarantees the CMS admin cookie is never sent to
// WordPress routes, while __Secure- still enforces HTTPS and omitting Domain
// prevents subdomains from sharing it. (RFC 6265bis forbids Path != "/" on __Host-.)
// Development (http://localhost or a LAN address): a plain name without Secure,
// still scoped to Path=/sumenep.

import { BASE_PATH } from "@/lib/base-path";

import { SESSION_TTL_MS } from "./config";

const PRODUCTION_NAME = "__Secure-sumenep_admin";
const DEVELOPMENT_NAME = "sumenep_admin_dev";
/**
 * Cookie name used in production until the 30 Nov 2026 release (Path=/, so it was also
 * sent to WordPress). Never read; login and logout expire it so it does not linger.
 */
export const LEGACY_PRODUCTION_NAME = "__Host-sumenep_admin";

/** 32 random bytes, base64url → exactly 43 characters. Anything else is not a session token. */
export const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const isProduction = () => process.env.NODE_ENV === "production";

export function sessionCookieName(): string {
  return isProduction() ? PRODUCTION_NAME : DEVELOPMENT_NAME;
}

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: typeof BASE_PATH;
  maxAge: number;
}

/** maxAge follows the 8-hour idle limit; the database stays the authority. */
export function sessionCookieOptions(maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)): SessionCookieOptions {
  return { httpOnly: true, secure: isProduction(), sameSite: "lax", path: BASE_PATH, maxAge: maxAgeSeconds };
}

// Logout marker. A response to a request sent BEFORE logout (a page or API read that was
// still in flight) can arrive AFTER it, and src/proxy.ts slides the session cookie on every
// such read, writing it back. The marker records "this browser logged out": while it is
// present the proxy ignores any session cookie and deletes it. Login removes the marker.
// The database stays the authority: the token is revoked at logout either way.
const PRODUCTION_LOGOUT_MARKER = "__Secure-sumenep_admin_out";
const DEVELOPMENT_LOGOUT_MARKER = "sumenep_admin_out_dev";

export function logoutMarkerName(): string {
  return isProduction() ? PRODUCTION_LOGOUT_MARKER : DEVELOPMENT_LOGOUT_MARKER;
}

/** Same scope as the session cookie; it lives as long as a session cookie could. maxAge 0 removes it. */
export function logoutMarkerOptions(maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)): SessionCookieOptions {
  return sessionCookieOptions(maxAgeSeconds);
}

/** Attributes that expire the legacy __Host- cookie (it must be matched with Secure and Path=/). */
export function legacyCookieExpiry(): { httpOnly: true; secure: true; sameSite: "lax"; path: "/"; maxAge: 0 } | null {
  return isProduction() ? { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 } : null;
}
