// Regression guard for C-01 (29 Nov 2026): the CMS runs under basePath
// "/sumenep" next to WordPress at "/". A browser URL without the prefix sends
// Server Actions to WordPress (404) — see src/lib/browser-url.ts.
//
//   npm run test:unit

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { articleEditPath } from "../../src/lib/admin-pagination";
import { BASE_PATH, hasBasePathPrefix, stripBasePath, withBasePath } from "../../src/lib/base-path";
import { ensureBrowserUrlInBasePath, replaceBrowserPath, type BrowserWindowLike } from "../../src/lib/browser-url";

const ID = "08810b64-adee-4fc9-8f57-387dc18cc967";

function fakeWindow(pathname: string, search = "", hash = "") {
  const calls: string[] = [];
  const win: BrowserWindowLike = {
    location: { pathname, search, hash },
    history: {
      replaceState(_data, _unused, url) {
        calls.push(String(url));
      },
    },
  };
  return { win, calls };
}

describe("withBasePath / stripBasePath", () => {
  it("adds the prefix exactly once", () => {
    assert.equal(BASE_PATH, "/sumenep");
    assert.equal(withBasePath("/admin/artikel/x"), "/sumenep/admin/artikel/x");
    assert.equal(withBasePath(withBasePath("/admin/artikel/x")), "/sumenep/admin/artikel/x");
    assert.equal(withBasePath("/sumenep"), "/sumenep");
    assert.equal(withBasePath("/sumenep?x=1"), "/sumenep?x=1");
    assert.equal(withBasePath("/"), "/sumenep");
  });
  it("leaves external, protocol-relative and empty values alone", () => {
    assert.equal(withBasePath("https://matamaduranews.com/"), "https://matamaduranews.com/");
    assert.equal(withBasePath("//evil.example/x"), "//evil.example/x");
    assert.equal(withBasePath(""), "");
  });
  it("does not treat look-alike prefixes as inside basePath", () => {
    assert.equal(hasBasePathPrefix("/sumenepx/admin"), false);
    assert.equal(withBasePath("/sumenepx/admin"), "/sumenep/sumenepx/admin");
  });
  it("strips the prefix for Next.js APIs", () => {
    assert.equal(stripBasePath("/sumenep/admin/artikel"), "/admin/artikel");
    assert.equal(stripBasePath("/sumenep"), "/");
    assert.equal(stripBasePath("/admin/artikel"), "/admin/artikel");
  });
});

describe("article editor URLs", () => {
  it("articleEditPath is app-relative (Next.js adds basePath)", () => {
    assert.equal(articleEditPath(ID), `/admin/artikel/${ID}`);
  });

  it("replaceBrowserPath shows the new article under /sumenep (C-01 fix)", () => {
    const { win, calls } = fakeWindow("/sumenep/admin/artikel/baru");
    replaceBrowserPath(articleEditPath(ID), win);
    assert.deepEqual(calls, [`/sumenep/admin/artikel/${ID}`]);
  });

  it("replaceBrowserPath never doubles the prefix", () => {
    const { win, calls } = fakeWindow("/sumenep/admin/artikel/baru");
    replaceBrowserPath(`/sumenep/admin/artikel/${ID}`, win);
    assert.deepEqual(calls, [`/sumenep/admin/artikel/${ID}`]);
  });

  it("ensureBrowserUrlInBasePath repairs a URL outside /sumenep before a Server Action", () => {
    const { win, calls } = fakeWindow(`/admin/artikel/${ID}`, "?status=draf", "#isi");
    const warn = console.warn;
    console.warn = () => {};
    try {
      assert.equal(ensureBrowserUrlInBasePath(win), true);
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(calls, [`/sumenep/admin/artikel/${ID}?status=draf#isi`]);
  });

  it("ensureBrowserUrlInBasePath leaves a correct URL untouched", () => {
    const { win, calls } = fakeWindow(`/sumenep/admin/artikel/${ID}`, "?status=draf");
    assert.equal(ensureBrowserUrlInBasePath(win), false);
    assert.deepEqual(calls, []);
  });

  it("does nothing without a browser window (server rendering)", () => {
    assert.equal(ensureBrowserUrlInBasePath(undefined), false);
    assert.doesNotThrow(() => replaceBrowserPath("/admin", undefined));
  });
});

// ─── Static scan of the source: no native browser URL with a bare "/…" path ──

const SRC = path.resolve(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

// A literal root path ("/…", '/…' or `/…`) passed straight to an API that does
// not know basePath. withBasePath(...) around it makes the pattern not match.
const NATIVE_URL_WITH_BARE_PATH: Array<[string, RegExp]> = [
  ["history.pushState/replaceState", /history\.(?:push|replace)State\([^)]*?,\s*["'`]\//],
  ["window.open", /window\.open\(\s*["'`]\//],
  ["location.assign/replace", /location\.(?:assign|replace)\(\s*["'`]\//],
  ["location.href =", /location\.href\s*=\s*["'`]\//],
  ["fetch", /\bfetch\(\s*["'`]\//],
  ["<form action>", /\baction=\{?\s*["'`]\//],
  ["<a href>", /<a\s[^>]*?\bhref=\{?\s*["'`]\//],
];

describe("source scan", () => {
  const files = sourceFiles(SRC);

  it("finds the source tree", () => {
    assert.ok(files.length > 100, `expected the app source under ${SRC}`);
  });

  for (const [api, pattern] of NATIVE_URL_WITH_BARE_PATH) {
    it(`${api} always goes through withBasePath()`, () => {
      const offenders = files.filter((file) => pattern.test(fs.readFileSync(file, "utf8"))).map((file) => path.relative(SRC, file));
      assert.deepEqual(offenders, [], `${api} with a bare "/…" path (missing basePath) in: ${offenders.join(", ")}`);
    });
  }

  it("client components call article Server Actions only through article-actions-client.ts", () => {
    const direct = files
      .filter((file) => !file.endsWith(path.join("articles", "article-actions-client.ts")))
      .filter((file) => {
        const text = fs.readFileSync(file, "utf8");
        return text.startsWith('"use client"') && text.includes("admin/(panel)/artikel/actions");
      })
      .map((file) => path.relative(SRC, file));
    assert.deepEqual(direct, []);
  });
});
