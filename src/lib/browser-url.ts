// Browser-native URL changes for the CMS, always inside BASE_PATH ("/sumenep").
//
// Why this exists (C-01, 29 Nov 2026): Next.js sends every Server Action as a
// POST to the URL of the page that is open (the router's canonical URL), and it
// syncs that URL from window.history.replaceState/pushState. The article editor
// replaced the URL with "/admin/artikel/<id>" — without "/sumenep" — so every
// later save, publish and status change was POSTed to WordPress (404).
//
// Rules (see src/lib/base-path.ts):
//   - change the address bar only through replaceBrowserPath(appPath);
//   - before calling a Server Action from the browser, ensureBrowserUrlInBasePath()
//     guarantees the action is POSTed to this app, never to WordPress.
// Both functions take the window as an optional argument so they can be unit-tested.

import { BASE_PATH, hasBasePathPrefix, withBasePath } from "./base-path";

export interface BrowserWindowLike {
  location: { pathname: string; search: string; hash: string };
  history: { replaceState(data: unknown, unused: string, url?: string | URL | null): void };
}

function currentWindow(): BrowserWindowLike | undefined {
  return typeof window === "undefined" ? undefined : window;
}

/**
 * Show `appPath` ("/admin/artikel/<id>") in the address bar without navigating.
 * The path is app-relative; BASE_PATH is added here exactly once.
 */
export function replaceBrowserPath(appPath: string, win: BrowserWindowLike | undefined = currentWindow()): void {
  if (!win) return;
  win.history.replaceState(null, "", withBasePath(appPath));
}

/**
 * Make sure the page URL is under BASE_PATH before a Server Action is called
 * (Next.js POSTs the action to that URL). Repairs the URL in place when it is
 * not, and returns true in that case so the caller could report it.
 */
export function ensureBrowserUrlInBasePath(win: BrowserWindowLike | undefined = currentWindow()): boolean {
  if (!win) return false;
  const { pathname, search, hash } = win.location;
  if (hasBasePathPrefix(pathname)) return false;
  win.history.replaceState(null, "", `${withBasePath(pathname)}${search}${hash}`);
  console.warn(`[sumenep] URL di luar ${BASE_PATH} (${pathname}) diperbaiki sebelum mengirim Server Action.`);
  return true;
}
