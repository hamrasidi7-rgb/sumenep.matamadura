// Public JSON feed of the SUMENEP headlines for the parent WordPress homepage
// (theme wpmedia-child/inc/sumenep-headline.php calls
// http://127.0.0.1:3200/sumenep/api/headlines?limit=4 and caches it 90 s, stale 1 h).
// The response shape is a contract with that theme: items[].title, url, standfirst,
// author, publishedAt, section{name,url}, image{url,path,width,height,alt}.

import { type NextRequest } from "next/server";

import { withBasePath } from "@/lib/base-path";
import type { ArticleView } from "@/lib/content";
import { SITE } from "@/lib/site";
import { cachedPublicArticleList, cachedPublicHomepage } from "@/server/homepage/public";

export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 4;
const MAX_LIMIT = 10;

function parseLimit(raw: string | null): number {
  if (!raw) return DEFAULT_LIMIT;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

function channelBaseUrl(): string {
  return SITE.url.replace(/\/+$/, "");
}

function channelUrl(subPath: string): string {
  const clean = subPath.startsWith("/") ? subPath : `/${subPath}`;
  return `${channelBaseUrl()}${clean}`;
}

function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin = new URL(channelBaseUrl()).origin;
  const normalized = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${origin}${normalized}`;
}

function serializeArticle(article: ArticleView) {
  const articlePath = withBasePath(`/artikel/${article.slug}`);
  const section = article.section
    ? {
        name: article.section.name,
        slug: article.section.slug,
        kind: article.section.kind,
        url: channelUrl(`/${article.section.kind}/${article.section.slug}`),
      }
    : null;

  // Media URLs are app-relative ("/media/…"); the WordPress theme only optimises
  // "/sumenep/media/…" through /sumenep/_next/image, so the basePath is added here.
  const imagePath = withBasePath(article.hero?.src ?? "");
  return {
    slug: article.slug,
    title: article.title,
    url: channelUrl(`/artikel/${article.slug}`),
    path: articlePath,
    standfirst: article.standfirst ?? "",
    publishedAt: article.publishedAt,
    readingMinutes: article.readingMinutes,
    author: article.author?.name ?? "Redaksi SUMENEP",
    section,
    image: imagePath
      ? {
          url: toAbsoluteUrl(imagePath),
          path: imagePath,
          width: article.hero.width,
          height: article.hero.height,
          alt: article.hero.alt || article.title,
        }
      : null,
  };
}

export async function GET(request: NextRequest) {
  const limit = parseLimit(request.nextUrl.searchParams.get("limit"));
  const order = request.nextUrl.searchParams.get("order") === "latest" ? "latest" : "editorial";

  try {
    const [homepage, latestPage] = await Promise.all([
      order === "editorial" ? cachedPublicHomepage() : Promise.resolve(null),
      cachedPublicArticleList("", "", "", "", 1, Math.max(limit + 2, 6)),
    ]);

    const picked: ArticleView[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: ArticleView | null | undefined) => {
      if (!item || item.isDemo || seen.has(item.slug) || picked.length >= limit) return;
      seen.add(item.slug);
      picked.push(item);
    };

    if (homepage?.hero) {
      pushUnique(homepage.hero);
    }
    if (homepage?.featured) {
      for (const f of homepage.featured) pushUnique(f);
    }
    for (const item of latestPage.items) {
      pushUnique(item);
    }

    return Response.json(
      {
        source: "sumenep",
        channelUrl: channelBaseUrl(),
        count: picked.length,
        generatedAt: new Date().toISOString(),
        items: picked.map(serializeArticle),
      },
      {
        headers: {
          "cache-control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      },
    );
  } catch (error) {
    console.error("[api/headlines] gagal mengambil berita SUMENEP:", error);
    return Response.json(
      {
        source: "sumenep",
        channelUrl: channelBaseUrl(),
        count: 0,
        items: [],
        error: "unavailable",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
