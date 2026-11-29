// Subfolder mount prefix for the SUMENEP – Mata Madura Next.js app
// (running under https://matamaduranews.com/sumenep alongside WordPress root).
// Must stay in sync with `basePath` in next.config.ts.
// Pure module (no Node or Next imports) so proxy.ts, Server/Client Components,
// and unit tests can all share it.
//
// ONE rule for every URL in the app (see also src/lib/browser-url.ts):
//   - code keeps app-relative paths: "/admin/artikel/<id>", "/artikel/<slug>";
//   - Next.js APIs (<Link>, useRouter, redirect, revalidatePath) add basePath
//     themselves → pass the app-relative path unchanged;
//   - browser-native APIs (history.pushState/replaceState, window.open,
//     location.*, fetch, <a href>, <form action>) do NOT know basePath → always
//     go through withBasePath(). It is idempotent, so a prefix is never doubled.
// Everything outside BASE_PATH on this domain is WordPress.

export const BASE_PATH = "/sumenep";

/** True when `value` (a path, optionally with ?query or #hash) is already under BASE_PATH. */
export function hasBasePathPrefix(value: string): boolean {
  return (
    value === BASE_PATH ||
    value.startsWith(`${BASE_PATH}/`) ||
    value.startsWith(`${BASE_PATH}?`) ||
    value.startsWith(`${BASE_PATH}#`)
  );
}

/**
 * Prefixes an app-internal root-relative path ("/...") with BASE_PATH ("/sumenep").
 * Safe to call repeatedly: leaves paths already under BASE_PATH, external URLs,
 * protocol-relative URLs ("//..."), hash fragments ("#..."), and empty strings intact.
 */
export function withBasePath(path: string): string {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return path;
  if (hasBasePathPrefix(path)) return path;
  if (path === "/") return BASE_PATH;
  return `${BASE_PATH}${path}`;
}

/**
 * Strips a leading BASE_PATH ("/sumenep") from an internal path so Next.js
 * Link/router/redirect() never duplicates the prefix.
 */
export function stripBasePath(path: string): string {
  if (!path || !hasBasePathPrefix(path)) return path;
  const rest = path.slice(BASE_PATH.length);
  if (!rest) return "/";
  if (rest.startsWith("?") || rest.startsWith("#")) return `/${rest}`;
  return rest;
}

/**
 * Resolves a site-relative or basePath-prefixed path into an absolute URL under
 * `siteUrl` (e.g. "https://matamaduranews.com/sumenep"), preserving any subfolder
 * prefix in `siteUrl` (unlike `new URL("/foo", siteUrl)`) without ever duplicating it.
 */
export function resolveSiteUrl(rawPath: string, siteUrl: string): string {
  if (/^https?:\/\//i.test(rawPath)) return rawPath;
  const cleanSite = siteUrl.replace(/\/+$/, "");
  const cleanPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  try {
    const parsedSite = new URL(cleanSite);
    const sitePath = parsedSite.pathname.replace(/\/+$/, "");
    if (
      sitePath &&
      (cleanPath === sitePath ||
        cleanPath.startsWith(`${sitePath}/`) ||
        cleanPath.startsWith(`${sitePath}?`) ||
        cleanPath.startsWith(`${sitePath}#`))
    ) {
      return `${parsedSite.origin}${cleanPath}`;
    }
    return `${cleanSite}${cleanPath}`;
  } catch {
    return `${cleanSite}${cleanPath}`;
  }
}
