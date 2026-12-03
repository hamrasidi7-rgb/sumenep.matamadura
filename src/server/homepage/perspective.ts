import type { MediaAsset, Section, SectionKind } from "@/content/types";
import type { ArticleView } from "@/lib/content";
import type { HomepageRubricBand } from "@/server/homepage/slots";

/**
 * Enam kolom/rubrik pada seksi "MEMBACA SUMENEP DARI PERSPEKTIF" di homepage:
 * Catatan Sumenep, Jalan-Jalan Sumenep, Membaca Sumenep, Orang Sumenep,
 * Suara Kepulauan, dan Pemerintahan (`/rubrik/pemerintahan`).
 */
export interface PerspectiveChannelConfig {
  kind: SectionKind;
  slug: string;
  name: string;
  /** Fallback kanal/rubrik untuk foto kartu bila kolom utama belum memiliki artikel terbit. */
  fallbackChannelKey?: string;
  fallbackImage: MediaAsset;
}

export const HOMEPAGE_PERSPECTIVE_CHANNELS: readonly PerspectiveChannelConfig[] = [
  {
    kind: "rubrik",
    slug: "catatan-sumenep",
    name: "Catatan Sumenep",
    fallbackImage: {
      src: "/demo/senja-perahu.webp",
      width: 1280,
      height: 720,
      alt: "Perahu nelayan menjelang senja",
    },
  },
  {
    kind: "rubrik",
    slug: "jalan-jalan-sumenep",
    name: "Jalan-Jalan Sumenep",
    fallbackImage: {
      src: "/demo/gerbang-keraton.webp",
      width: 774,
      height: 345,
      alt: "Gerbang keraton Sumenep",
    },
  },
  {
    kind: "rubrik",
    slug: "membaca-sumenep",
    name: "Membaca Sumenep",
    fallbackImage: {
      src: "/demo/ruang-kelas.webp",
      width: 777,
      height: 339,
      alt: "Suasana belajar di Sumenep",
    },
  },
  {
    kind: "rubrik",
    slug: "orang-sumenep",
    name: "Orang Sumenep",
    fallbackImage: {
      src: "/demo/nelayan.webp",
      width: 780,
      height: 330,
      alt: "Warga Sumenep di kawasan pesisir",
    },
  },
  {
    kind: "rubrik",
    slug: "suara-kepulauan",
    name: "Suara Kepulauan",
    fallbackImage: {
      src: "/demo/ilustrasi-gugus-pulau.svg",
      width: 1280,
      height: 720,
      alt: "Gugus pulau di Kepulauan Sumenep",
    },
  },
  {
    kind: "rubrik",
    slug: "pemerintahan",
    name: "Pemerintahan",
    fallbackChannelKey: "kanal:politik-pemerintahan",
    fallbackImage: {
      src: "/demo/gerbang-keraton.webp",
      width: 774,
      height: 345,
      alt: "Pemerintahan Kabupaten Sumenep",
    },
  },
] as const;

export interface EditorialPerspectiveCard {
  section: Section;
  name: string;
  image: MediaAsset;
  /** ID artikel yang dipilih sebagai foto unggulan kanal (untuk pengecualian duplikasi). */
  articleId: string | null;
}

export interface EditorialLatestStoryItem {
  article: ArticleView;
  channelName: string;
}

export function articleIdentity(article: Pick<ArticleView, "id" | "slug">): string {
  return article.id || article.slug;
}

export function hasUsableEditorialPhoto(article: ArticleView): boolean {
  const metadata = `${article.hero.alt} ${article.hero.caption ?? ""}`;
  return (
    Boolean(article.hero.src) &&
    !article.isDemo &&
    !/^\s*\[(?:uji|test|qa)\b/i.test(article.title) &&
    !/\b(?:ilustrasi|placeholder|gambar uji|test image)\b/i.test(metadata) &&
    !article.hero.src.includes("/demo/")
  );
}

/**
 * Menyusun 6 kartu kanal "MEMBACA SUMENEP DARI PERSPEKTIF" beserta daftar berita
 * di bawahnya tanpa duplikasi berbasis ID artikel.
 *
 * Seluruh artikel yang sudah dipakai oleh 6 kanal Membaca Sumenep (dan Hero)
 * dikecualikan pada tahap penyusunan data — bukan disembunyikan lewat CSS —
 * sehingga artikel yang memiliki beberapa kategori tetap tampil maksimal 1 kali.
 */
export function resolveHomepagePerspectiveAndFeed(input: {
  sections: readonly Section[];
  channelArticlesByKey: ReadonlyMap<string, readonly ArticleView[]>;
  publicArticles: readonly ArticleView[];
  heroArticle: ArticleView | null;
  featured: readonly ArticleView[];
  rubricBands: readonly HomepageRubricBand[];
  latest: readonly ArticleView[];
  maxLatestStories?: number;
}): {
  perspectiveCards: EditorialPerspectiveCard[];
  latestStories: EditorialLatestStoryItem[];
  featured: ArticleView[];
  rubricBands: HomepageRubricBand[];
  latest: ArticleView[];
  usedPerspectiveArticleIds: string[];
} {
  const sectionMap = new Map(input.sections.map((s) => [`${s.kind}:${s.slug}`, s]));
  const channelNames = new Map(
    input.sections.filter((s) => s.kind === "kanal").map((s) => [s.slug, s.name]),
  );

  const usedPerspectiveIds = new Set<string>();
  const perspectiveCards: EditorialPerspectiveCard[] = [];

  for (const cfg of HOMEPAGE_PERSPECTIVE_CHANNELS) {
    const key = `${cfg.kind}:${cfg.slug}`;
    const section = sectionMap.get(key) ?? (cfg.fallbackChannelKey ? sectionMap.get(cfg.fallbackChannelKey) : undefined);
    if (!section) continue;

    const primaryCandidates = input.channelArticlesByKey.get(key) ?? [];
    const fallbackCandidates = cfg.fallbackChannelKey ? (input.channelArticlesByKey.get(cfg.fallbackChannelKey) ?? []) : [];
    const pickFrom = (list: readonly ArticleView[]) =>
      list.find((a) => hasUsableEditorialPhoto(a) && !usedPerspectiveIds.has(articleIdentity(a))) ??
      list.find(hasUsableEditorialPhoto) ??
      null;

    // Utamakan artikel berfoto layak dari kolom utama; bila kolom baru belum memiliki
    // artikel terbit, gunakan foto cadangan dari fallbackChannelKey tanpa mengubah tautan kolom.
    const chosen = pickFrom(primaryCandidates) ?? pickFrom(fallbackCandidates);

    const chosenId = chosen ? articleIdentity(chosen) : null;
    if (chosenId) usedPerspectiveIds.add(chosenId);

    perspectiveCards.push({
      section,
      name: cfg.name,
      image: chosen?.hero ?? cfg.fallbackImage,
      articleId: chosenId,
    });
  }

  // Kumpulan ID artikel yang sudah tampil di atas (6 kanal Membaca Sumenep + Hero).
  const excludedIds = new Set<string>(usedPerspectiveIds);
  if (input.heroArticle) {
    excludedIds.add(articleIdentity(input.heroArticle));
  }

  const maxStories = input.maxLatestStories ?? 5;
  const latestStories: EditorialLatestStoryItem[] = [];
  for (const article of input.publicArticles) {
    if (latestStories.length >= maxStories) break;
    if (!hasUsableEditorialPhoto(article)) continue;
    if (!article.kanal || !channelNames.has(article.kanal)) continue;
    const key = articleIdentity(article);
    if (excludedIds.has(key)) continue;
    excludedIds.add(key);
    latestStories.push({
      article,
      channelName: channelNames.get(article.kanal)!,
    });
  }

  const takeUnique = (items: readonly ArticleView[]): ArticleView[] => {
    const out: ArticleView[] = [];
    for (const item of items) {
      const key = articleIdentity(item);
      if (excludedIds.has(key)) continue;
      excludedIds.add(key);
      out.push(item);
    }
    return out;
  };

  const featured = takeUnique(input.featured);
  const rubricBands = input.rubricBands
    .map((band) => ({ ...band, articles: takeUnique(band.articles) }))
    .filter((band) => band.articles.length > 0);
  const latest = takeUnique(input.latest);

  return {
    perspectiveCards,
    latestStories,
    featured,
    rubricBands,
    latest,
    usedPerspectiveArticleIds: [...usedPerspectiveIds],
  };
}
