import "server-only";

import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

import { unstable_cache, updateTag } from "next/cache";

import type { RecommendationCandidate } from "@/lib/baca-juga";
import type { ArticleView } from "@/lib/content";
import { getDb } from "@/server/db";

import { publicArchiveCandidates, publicArticleView, publicRedirectTarget, publicRelatedViews } from "./view";

// Public reads of CMS articles, through the Next.js data cache (design:
// docs/06-cache-seo.md). Pages that use them render dynamically — their HTML
// is never stored by the Hostinger CDN — while the database is asked at most
// once per CACHE_SECONDS per article, and immediately again after any change
// made in the CMS (updateTag in the Server Actions).
//
// A scheduled article shows up at the latest CACHE_SECONDS after its time.

export const ARTICLES_TAG = "articles";
const CACHE_SECONDS = Number(process.env.CMS_CACHE_SECONDS) || 60;
const options = { tags: [ARTICLES_TAG], revalidate: CACHE_SECONDS };

const WP_FASTCGI_CACHE_DIR = "/var/cache/nginx/matamaduranews";
const WP_HEADLINE_REDIS_KEY = "mmn_wp1v:transient:matamadura_sumenep_headlines_v1_4";

export const cachedPublicArticle = unstable_cache(
  async (slug: string): Promise<ArticleView | null> => publicArticleView(getDb(), slug),
  ["cms-public-article"],
  options,
);

export const cachedRedirectTarget = unstable_cache(
  async (slug: string): Promise<string | null> => publicRedirectTarget(getDb(), slug),
  ["cms-public-redirect"],
  options,
);

export const cachedRelated = unstable_cache(
  async (slug: string, kanal: string | null, rubrik: string | null, limit: number): Promise<ArticleView[]> =>
    publicRelatedViews(getDb(), { slug, kanal: kanal ?? undefined, rubrik: rubrik ?? undefined }, limit),
  ["cms-public-related"],
  options,
);

export const cachedPublicArchiveCandidates = unstable_cache(
  async (): Promise<RecommendationCandidate[]> => publicArchiveCandidates(getDb()),
  ["cms-public-archive-candidates"],
  options,
);

/**
 * Hapus cache homepage WordPress (Nginx FastCGI + Redis transient headline)
 * secara non-blocking agar perubahan artikel/Hero di CMS Sumenep langsung
 * tampil di blok Headline https://matamaduranews.com tanpa menunggu TTL.
 */
function purgeParentHomepageHeadlineCache(): void {
  // 1. Hapus berkas cache FastCGI Nginx untuk GET & HEAD https://matamaduranews.com/
  try {
    for (const method of ["GET", "HEAD"]) {
      const hash = crypto.createHash("md5").update(`https${method}matamaduranews.com/`).digest("hex");
      const cacheFile = path.join(WP_FASTCGI_CACHE_DIR, hash.slice(-1), hash.slice(-3, -1), hash);
      if (fs.existsSync(cacheFile)) {
        fs.unlinkSync(cacheFile);
      }
    }
  } catch {
    // Jangan pernah gagalkan aksi simpan CMS jika berkas cache sedang tidak ada / terkunci.
  }

  // 2. Hapus transient headline WordPress di Redis lokal (127.0.0.1:6379) secara non-blocking.
  try {
    const keyBuf = Buffer.from(WP_HEADLINE_REDIS_KEY, "utf8");
    const cmd = `*2\r\n$3\r\nDEL\r\n$${keyBuf.length}\r\n${WP_HEADLINE_REDIS_KEY}\r\n`;
    const sock = net.createConnection({ host: "127.0.0.1", port: 6379 });
    sock.setTimeout(500);
    sock.once("connect", () => {
      sock.end(cmd);
    });
    sock.on("timeout", () => sock.destroy());
    sock.on("error", () => sock.destroy());
  } catch {
    // Abaikan error koneksi Redis; transient tetap kedaluwarsa otomatis dalam 90 detik.
  }
}

/** Call from every Server Action that changes what readers can see. */
export function refreshPublicArticles(): void {
  updateTag(ARTICLES_TAG);
  purgeParentHomepageHeadlineCache();
}
