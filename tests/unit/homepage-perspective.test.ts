import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sectionHref } from "@/content/sections";
import type { Section } from "@/content/types";
import type { ArticleView } from "@/lib/content";
import {
  HOMEPAGE_PERSPECTIVE_CHANNELS,
  resolveHomepagePerspectiveAndFeed,
} from "@/server/homepage/perspective";

const SECTIONS: Section[] = [
  { kind: "kanal", slug: "politik-pemerintahan", name: "Politik & Pemerintahan", description: "" },
  { kind: "kanal", slug: "pendidikan", name: "Pendidikan", description: "" },
  { kind: "kanal", slug: "kesehatan", name: "Kesehatan", description: "" },
  { kind: "kanal", slug: "ekonomi", name: "Ekonomi", description: "" },
  { kind: "kanal", slug: "profil-sumenep", name: "Profil Sumenep", description: "" },
  { kind: "rubrik", slug: "catatan-sumenep", name: "Catatan Sumenep", description: "" },
  { kind: "rubrik", slug: "jalan-jalan-sumenep", name: "Jalan-Jalan Sumenep", description: "" },
  { kind: "rubrik", slug: "membaca-sumenep", name: "Membaca Sumenep", description: "" },
  { kind: "rubrik", slug: "orang-sumenep", name: "Orang Sumenep", description: "" },
  { kind: "rubrik", slug: "suara-kepulauan", name: "Suara Kepulauan", description: "" },
  { kind: "rubrik", slug: "pemerintahan", name: "Pemerintahan", description: "" },
];

function makeArticle(id: string, slug: string, kanal: string, rubrik?: string): ArticleView {
  return {
    id,
    slug,
    title: `Judul ${slug}`,
    standfirst: `Ringkasan ${slug}`,
    kanal,
    ...(rubrik ? { rubrik } : {}),
    author: { slug: "redaksi", name: "Redaksi", role: "Redaksi" },
    publishedAt: "2026-12-03T08:00:00.000Z",
    readingMinutes: 4,
    template: "standard",
    hero: { src: `/sumenep/media/2026/12/${id}.webp`, width: 1200, height: 750, alt: `Foto ${slug}` },
    body: [],
    tags: [],
  };
}

describe("homepage Membaca Sumenep dari Perspektif (6 kolom + deduplikasi ID)", () => {
  it("renders all 6 columns including Pemerintahan linked to /rubrik/pemerintahan and excludes used IDs from bottom list", () => {
    const aCatatan = makeArticle("id-1", "guru-keteladanan", "pendidikan", "catatan-sumenep");
    const aJalan = makeArticle("id-2", "gili-iyang", "kesehatan", "jalan-jalan-sumenep");
    const aMembaca = makeArticle("id-3", "saronen-upi", "pendidikan", "membaca-sumenep");
    const aOrang = makeArticle("id-4", "sakit-seorang-diri", "profil-sumenep", "orang-sumenep");
    const aKepulauan = makeArticle("id-5", "blok-migas", "ekonomi", "suara-kepulauan");
    const aPemerintahan = makeArticle("id-6", "apbd-sumenep-terbaru", "politik-pemerintahan", "pemerintahan");
    // Extra non-duplicate articles that SHOULD appear in the bottom news list
    const aExtra1 = makeArticle("id-7", "apbd-sumenep-2027", "politik-pemerintahan");
    const aExtra2 = makeArticle("id-8", "pelabuhan-kalianget", "ekonomi", "suara-kepulauan");
    const aExtra3 = makeArticle("id-9", "beasiswa-kepulauan", "pendidikan");

    const allPublic = [aExtra1, aExtra2, aExtra3, aKepulauan, aMembaca, aOrang, aCatatan, aPemerintahan, aJalan];
    const byKey = new Map<string, ArticleView[]>([
      ["rubrik:catatan-sumenep", [aCatatan]],
      ["rubrik:jalan-jalan-sumenep", [aJalan]],
      ["rubrik:membaca-sumenep", [aMembaca]],
      ["rubrik:orang-sumenep", [aOrang]],
      ["rubrik:suara-kepulauan", [aKepulauan, aExtra2]],
      ["rubrik:pemerintahan", [aPemerintahan]],
      ["kanal:politik-pemerintahan", [aPemerintahan, aExtra1]],
    ]);

    const feed = resolveHomepagePerspectiveAndFeed({
      sections: SECTIONS,
      channelArticlesByKey: byKey,
      publicArticles: allPublic,
      heroArticle: aPemerintahan,
      featured: [aCatatan, aExtra1],
      rubricBands: [],
      latest: [aExtra2, aExtra3, aJalan],
    });

    // 1. All 6 columns exist in exact order with Pemerintahan as #6
    assert.equal(feed.perspectiveCards.length, 6);
    assert.deepEqual(
      feed.perspectiveCards.map((c) => c.name),
      [
        "Catatan Sumenep",
        "Jalan-Jalan Sumenep",
        "Membaca Sumenep",
        "Orang Sumenep",
        "Suara Kepulauan",
        "Pemerintahan",
      ],
    );
    const pemCard = feed.perspectiveCards[5];
    assert.equal(sectionHref(pemCard.section), "/rubrik/pemerintahan");
    assert.equal(pemCard.articleId, "id-6");
    assert.equal(pemCard.image.src, aPemerintahan.hero.src);

    // 2. All 6 channel cards use 6 distinct article IDs
    const usedIds = new Set(feed.usedPerspectiveArticleIds);
    assert.equal(usedIds.size, 6);

    // 3. Bottom news list strictly excludes all 6 IDs used in Membaca Sumenep and displays remaining stories normally
    const bottomIds = feed.latestStories.map((s) => s.article.id);
    assert.deepEqual(bottomIds, ["id-7", "id-8", "id-9"]);
    for (const id of bottomIds) {
      assert.ok(!usedIds.has(id!), `article ${id} duplicated between Membaca Sumenep and bottom list`);
    }

    // 4. Lower homepage sections also never duplicate any ID already shown
    assert.equal(feed.featured.length, 0);
    assert.equal(feed.latest.length, 0);
  });

  it("falls back to kanal politik-pemerintahan cover photo when rubrik pemerintahan has no published articles yet, while keeping /rubrik/pemerintahan link and zero duplicates", () => {
    const a1 = makeArticle("id-1", "guru", "pendidikan", "catatan-sumenep");
    const a2 = makeArticle("id-2", "gili", "kesehatan", "jalan-jalan-sumenep");
    const a3 = makeArticle("id-3", "saronen", "pendidikan", "membaca-sumenep");
    const a4 = makeArticle("id-4", "sakit", "profil-sumenep", "orang-sumenep");
    const a5 = makeArticle("id-5", "migas", "ekonomi", "suara-kepulauan");
    const a6 = makeArticle("id-6", "pkb", "politik-pemerintahan", "catatan-sumenep");

    const byKey = new Map<string, ArticleView[]>([
      ["rubrik:catatan-sumenep", [a1, a6]],
      ["rubrik:jalan-jalan-sumenep", [a2]],
      ["rubrik:membaca-sumenep", [a3]],
      ["rubrik:orang-sumenep", [a4]],
      ["rubrik:suara-kepulauan", [a5]],
      ["rubrik:pemerintahan", []],
      ["kanal:politik-pemerintahan", [a6]],
    ]);

    const feed = resolveHomepagePerspectiveAndFeed({
      sections: SECTIONS,
      channelArticlesByKey: byKey,
      publicArticles: [a5, a3, a4, a1, a6, a2],
      heroArticle: a6,
      featured: [],
      rubricBands: [],
      latest: [],
    });

    assert.equal(HOMEPAGE_PERSPECTIVE_CHANNELS.length, 6);
    assert.equal(feed.perspectiveCards.length, 6);
    assert.equal(sectionHref(feed.perspectiveCards[5].section), "/rubrik/pemerintahan");
    assert.equal(feed.perspectiveCards[5].image.src, a6.hero.src);
    assert.equal(feed.latestStories.length, 0);
  });
});
