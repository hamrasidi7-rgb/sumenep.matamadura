// Where to go after login. Only paths inside the CMS are accepted, so the login
// form cannot be abused as an open redirect (e.g. ?next=//evil.example).
// Returns an app-relative path ("/admin...") so Next.js redirect() applies basePath once.

import { stripBasePath } from "@/lib/base-path";

const ADMIN_PATH = /^\/admin(?:\/[A-Za-z0-9/_-]*)?(?:\?[A-Za-z0-9=&%_.-]*)?$/;

export function safeNextPath(value: unknown, fallback = "/admin"): string {
  if (typeof value !== "string" || value.length > 300) return fallback;
  const normalized = stripBasePath(value);
  if (!ADMIN_PATH.test(normalized) || normalized.includes("//") || normalized.startsWith("/admin/login")) return fallback;
  return normalized;
}
