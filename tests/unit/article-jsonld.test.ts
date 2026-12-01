import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildArticleJsonLd, jsonLdScript } from "@/lib/article-jsonld";
import { buildArticleMetadata } from "@/lib/article-social";
import type { ArticleView } from "@/lib/content";

// Production runs under a subfolder of the WordPress domain; every absolute URL
// must keep "/sumenep" exactly once, or it points at WordPress (404).
const SITE = {
  url: "https://matamaduranews.com/sumenep",
  name: "SUMENEP – Mata Madura",
  locale: "id_ID",
  description: "Catatan, berita, dan perspektif tentang Sumenep.",
};

function makeArticle(overrides: Partial<ArticleView> = {}): ArticleView {
  return {
    slug: "setelah-bupati-fauzi-apa-giliran-pkb",
    title: "Setelah Bupati Fauzi, Apa Giliran PKB? Menakar Cabup PKB Sumenep",
    standfirst: "Membaca peta kekuatan PKB Sumenep menuju pemilihan kepala daerah berikutnya.",
    kanal: "politik-pemerintahan",
    rubrik: "catatan-sumenep",
    section: { slug: "catatan-sumenep", kind: "rubrik", name: "Catatan Sumenep", description: "Gagasan tentang Sumenep." },
    author: { slug: "gus-dolla", name: "Gus Dolla", role: "Kolumnis" },
    publishedAt: "2026-11-25T04:26:00.000Z",
    updatedAt: "2026-11-25T04:30:00.000Z",
    readingMinutes: 4,
    template: "feature",
    hero: { src: "/media/2026/11/b394016efc207243.webp", width: 1200, height: 750, alt: "Menakar Cabup PKB Sumenep" },
    body: [],
    tags: ["politik", "sumenep"],
    ...overrides,
  };
}

type Graph = { "@context": string; "@graph": Array<Record<string, unknown>> };

describe("article JSON-LD (NewsArticle + BreadcrumbList)", () => {
  test("NewsArticle has headline, dates, image, author, publisher and URLs under /sumenep", () => {
    const ld = buildArticleJsonLd(makeArticle(), SITE) as Graph;
    assert.equal(ld["@context"], "https://schema.org");
    const article = ld["@graph"].find((n) => n["@type"] === "NewsArticle")!;
    const url = "https://matamaduranews.com/sumenep/artikel/setelah-bupati-fauzi-apa-giliran-pkb";
    assert.equal(article.url, url);
    assert.equal(article["@id"], `${url}#article`);
    assert.deepEqual(article.mainEntityOfPage, { "@type": "WebPage", "@id": url });
    assert.equal(article.headline, "Setelah Bupati Fauzi, Apa Giliran PKB? Menakar Cabup PKB Sumenep");
    assert.equal(article.datePublished, "2026-11-25T04:26:00.000Z");
    assert.equal(article.dateModified, "2026-11-25T04:30:00.000Z");
    assert.equal(article.inLanguage, "id-ID");
    assert.equal(article.articleSection, "Catatan Sumenep");
    assert.equal(article.keywords, "politik, sumenep");
    const [image] = article.image as Array<Record<string, unknown>>;
    assert.equal(image.url, "https://matamaduranews.com/sumenep/media/2026/11/b394016efc207243.webp");
    assert.equal((article.author as Record<string, unknown>).url, "https://matamaduranews.com/sumenep/penulis/gus-dolla");
    const publisher = article.publisher as Record<string, unknown>;
    assert.equal(publisher["@type"], "NewsMediaOrganization");
    assert.equal(publisher.name, "Mata Madura");
    assert.match(String((publisher.logo as Record<string, unknown>).url), /^https:\/\/matamaduranews\.com\/wp-content\/uploads\//);
  });

  test("a path that already carries /sumenep is not prefixed twice", () => {
    const ld = buildArticleJsonLd(makeArticle({ hero: { src: "/sumenep/media/x.webp", width: 1200, height: 750, alt: "" } }), SITE) as Graph;
    const article = ld["@graph"].find((n) => n["@type"] === "NewsArticle")!;
    assert.equal((article.image as Array<Record<string, unknown>>)[0].url, "https://matamaduranews.com/sumenep/media/x.webp");
  });

  test("breadcrumb: Mata Madura > Sumenep > section > article", () => {
    const ld = buildArticleJsonLd(makeArticle(), SITE) as Graph;
    const crumbs = ld["@graph"].find((n) => n["@type"] === "BreadcrumbList")!.itemListElement as Array<Record<string, unknown>>;
    assert.deepEqual(
      crumbs.map((c) => [c.position, c.name, c.item]),
      [
        [1, "Mata Madura", "https://matamaduranews.com/"],
        [2, "Sumenep", "https://matamaduranews.com/sumenep"],
        [3, "Catatan Sumenep", "https://matamaduranews.com/sumenep/rubrik/catatan-sumenep"],
        [4, "Setelah Bupati Fauzi, Apa Giliran PKB? Menakar Cabup PKB Sumenep", "https://matamaduranews.com/sumenep/artikel/setelah-bupati-fauzi-apa-giliran-pkb"],
      ],
    );
  });

  test("the script payload cannot close its <script> tag", () => {
    const payload = jsonLdScript(buildArticleJsonLd(makeArticle({ title: "Judul </script><script>alert(1)</script>" }), SITE));
    assert.equal(payload.includes("<"), false);
    assert.equal(JSON.parse(payload)["@graph"][0].headline, "Judul </script><script>alert(1)</script>");
  });
});

describe("Open Graph URLs under the /sumenep subfolder", () => {
  test("og:url and og:image keep /sumenep (live 1 Dec 2026 pointed at WordPress: 404)", () => {
    const meta = buildArticleMetadata(makeArticle(), SITE);
    const og = meta.openGraph as { url?: string; images?: Array<{ url: string }> };
    assert.equal(og.url, "https://matamaduranews.com/sumenep/artikel/setelah-bupati-fauzi-apa-giliran-pkb");
    assert.equal(og.images?.[0].url, "https://matamaduranews.com/sumenep/media/2026/11/b394016efc207243.webp");
  });
});
