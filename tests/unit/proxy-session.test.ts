import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { NextRequest } from "next/server";

import { config, proxy } from "@/proxy";
import { logoutMarkerName, sessionCookieName } from "@/server/auth/cookie";
import { generateSessionToken } from "@/server/auth/tokens";

// The proxy's handling of the session cookie around logout (src/proxy.ts).
// Requests carry the basePath exactly as the browser sends them.

const BASE = "http://localhost/sumenep";

function request(path: string, cookies: Record<string, string>, init: { method?: string; headers?: Record<string, string> } = {}) {
  const cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ");
  return new NextRequest(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { host: "localhost", ...(cookie ? { cookie } : {}), ...(init.headers ?? {}) },
    nextConfig: { basePath: "/sumenep" },
  });
}

/** Set-Cookie headers of a proxy response, by cookie name. */
function setCookies(response: Response): Map<string, string> {
  const out = new Map<string, string>();
  for (const value of response.headers.getSetCookie()) out.set(value.slice(0, value.indexOf("=")), value);
  return out;
}

describe("proxy matcher", () => {
  test("router prefetches skip the proxy on pages (Next.js 16 strips the header before the proxy runs)", () => {
    const pages = config.matcher.filter((m) => typeof m !== "string");
    assert.deepEqual(pages.map((m) => m.source), ["/admin/:path*", "/pratinjau/:path*"]);
    for (const m of pages) assert.ok(m.missing.some((h) => h.type === "header" && h.key === "next-router-prefetch"), m.source);
    // the API stays fully behind the proxy
    assert.ok(config.matcher.includes("/api/admin/:path*"));
  });
});

describe("session cookie in the proxy", () => {
  const session = sessionCookieName();
  const marker = logoutMarkerName();

  test("logged in: a page read slides the cookie (Path=/sumenep, 8 hours)", () => {
    const token = generateSessionToken();
    const res = proxy(request("/admin/artikel", { [session]: token }));
    assert.equal(res.headers.get("location"), null);
    const sc = setCookies(res).get(session) ?? "";
    assert.match(sc, new RegExp(`^${session}=${token};`));
    assert.match(sc, /Path=\/sumenep/);
    assert.match(sc, /Max-Age=28800/);
  });

  test("after logout: a session cookie written back by a late response is ignored and deleted", () => {
    const res = proxy(request("/admin/artikel", { [session]: generateSessionToken(), [marker]: "1" }));
    assert.equal(res.status, 307);
    const location = new URL(res.headers.get("location") ?? "");
    assert.equal(location.pathname, "/sumenep/admin/login");
    assert.equal(location.searchParams.get("next"), "/admin/artikel");
    assert.match(setCookies(res).get(session) ?? "", /Max-Age=0/);
  });

  test("after logout: the login page loads and the written-back cookie is deleted", () => {
    const res = proxy(request("/admin/login", { [session]: generateSessionToken(), [marker]: "1" }));
    assert.equal(res.headers.get("location"), null);
    assert.match(setCookies(res).get(session) ?? "", /Max-Age=0/);
  });

  test("after logout: the API answers 401 and deletes the cookie", async () => {
    const res = proxy(request("/api/admin/me", { [session]: generateSessionToken(), [marker]: "1" }));
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: "unauthorized" });
    assert.match(setCookies(res).get(session) ?? "", /Max-Age=0/);
  });

  test("the login POST is never given a deletion (the login sets the new cookie in that response)", () => {
    const res = proxy(
      request("/admin/login", { [session]: generateSessionToken(), [marker]: "1" }, { method: "POST", headers: { origin: "http://localhost", "sec-fetch-site": "same-origin" } }),
    );
    assert.equal(res.status, 200);
    assert.equal(setCookies(res).has(session), false);
  });

  test("marker without a session cookie: normal login redirect, nothing to delete", () => {
    const res = proxy(request("/admin", { [marker]: "1" }));
    assert.equal(res.status, 307);
    assert.equal(new URL(res.headers.get("location") ?? "").pathname, "/sumenep/admin/login");
    assert.equal(setCookies(res).size, 0);
  });
});
