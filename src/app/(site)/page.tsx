import type { Metadata } from "next";

import type { MediaAsset } from "@/content/types";
import { EditorialLatestStories, EditorialNote } from "@/components/home/EditorialNote";
import { FeaturedArticles } from "@/components/home/FeaturedArticles";
import { HeroArticle } from "@/components/home/HeroArticle";
import { LatestArticles } from "@/components/home/LatestArticles";
import { RubricBands } from "@/components/home/RubricBands";
import { buildHomeJsonLd, jsonLdScript, PUBLISHER_LOGO_URL } from "@/lib/article-jsonld";
import { resolveSiteUrl } from "@/lib/base-path";
import { getHomepage, getSections, listArticles } from "@/lib/content";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

const HOMEPAGE_RUBRIC_ORDER = [
  "catatan-sumenep",
  "jalan-jalan-sumenep",
  "membaca-sumenep",
  "orang-sumenep",
  "suara-kepulauan",
] as const;

const HOMEPAGE_RUBRIC_NAMES: Record<(typeof HOMEPAGE_RUBRIC_ORDER)[number], string> = {
  "catatan-sumenep": "Catatan Sumenep",
  "jalan-jalan-sumenep": "Jalan-Jalan Sumenep",
  "membaca-sumenep": "Membaca Sumenep",
  "orang-sumenep": "Orang Sumenep",
  "suara-kepulauan": "Suara Kepulauan",
};

const RUBRIC_PHOTO_FALLBACKS: Record<(typeof HOMEPAGE_RUBRIC_ORDER)[number], MediaAsset> = {
  "catatan-sumenep": {
    src: "/demo/senja-perahu.webp",
    width: 1280,
    height: 720,
    alt: "Perahu nelayan menjelang senja",
  },
  "jalan-jalan-sumenep": {
    src: "/demo/gerbang-keraton.webp",
    width: 774,
    height: 345,
    alt: "Gerbang keraton Sumenep",
  },
  "membaca-sumenep": {
    src: "/demo/ruang-kelas.webp",
    width: 777,
    height: 339,
    alt: "Suasana belajar di Sumenep",
  },
  "orang-sumenep": {
    src: "/demo/nelayan.webp",
    width: 780,
    height: 330,
    alt: "Warga Sumenep di kawasan pesisir",
  },
  "suara-kepulauan": {
    src: "/demo/ilustrasi-gugus-pulau.svg",
    width: 1280,
    height: 720,
    alt: "Gugus pulau di Kepulauan Sumenep",
  },
};

type PublicArticleView = Awaited<ReturnType<typeof listArticles>>["items"][number];

function hasUsableEditorialPhoto(article: PublicArticleView): boolean {
  const metadata = `${article.hero.alt} ${article.hero.caption ?? ""}`;
  return (
    Boolean(article.hero.src) &&
    !article.isDemo &&
    !/^\s*\[(?:uji|test|qa)\b/i.test(article.title) &&
    !/\b(?:ilustrasi|placeholder|gambar uji|test image)\b/i.test(metadata) &&
    !article.hero.src.includes("/demo/")
  );
}

// Share title, description and image for the channel homepage (restored from the
// VPS release of 29 Nov 2026). The canonical has no trailing slash: "/sumenep/"
// answers 308 → "/sumenep".
const HOME_SHARE_TITLE = "Kejutan di Halaman Sumenep";
const HOME_SHARE_DESCRIPTION =
  "Kejutan di Halaman Sumenep — Liputan, analisis, dan kabar terbaru pilihan dari Sumenep | Mata Madura";

export async function generateMetadata(): Promise<Metadata> {
  // Hero photo of the day when there is one, else the default card, else the Mata Madura logo.
  let ogImageUrl = resolveSiteUrl("/og-default.png", SITE.url) || PUBLISHER_LOGO_URL;
  let ogImageAlt = HOME_SHARE_TITLE;
  try {
    const hero = (await getHomepage()).hero;
    if (hero?.hero?.src) {
      ogImageUrl = resolveSiteUrl(hero.hero.src, SITE.url);
      const alt = hero.hero.alt?.trim().replace(/^[.,\s_-]+|[.,\s_-]+$/g, "");
      ogImageAlt = alt || hero.title || HOME_SHARE_TITLE;
    }
  } catch {
    // keep the default card
  }
  return {
    title: { absolute: `${HOME_SHARE_TITLE} | Mata Madura` },
    description: HOME_SHARE_DESCRIPTION,
    alternates: { canonical: SITE.url },
    openGraph: {
      type: "website",
      locale: SITE.locale,
      url: SITE.url,
      siteName: "Mata Madura",
      title: HOME_SHARE_TITLE,
      description: HOME_SHARE_DESCRIPTION,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: ogImageAlt }],
    },
    twitter: { card: "summary_large_image", title: HOME_SHARE_TITLE, description: HOME_SHARE_DESCRIPTION, images: [ogImageUrl] },
  };
}

export default async function HomePage() {
  const [home, sections, publicArticles] = await Promise.all([
    getHomepage(),
    getSections(),
    listArticles({ perPage: 50 }),
  ]);
  const rubrics = sections.filter((section) => section.kind === "rubrik");
  const channelNames = new Map(
    sections.filter((section) => section.kind === "kanal").map((section) => [section.slug, section.name]),
  );
  const rubricBySlug = new Map(rubrics.map((section) => [section.slug, section]));
  const rubricCandidates = await Promise.all(
    HOMEPAGE_RUBRIC_ORDER.map(async (slug) => {
      const section = rubricBySlug.get(slug);
      if (!section) return null;
      const rubricArticles = await listArticles({ kind: "rubrik", section: slug, perPage: 50 });
      const image = rubricArticles.items.find(hasUsableEditorialPhoto)?.hero ?? RUBRIC_PHOTO_FALLBACKS[slug];
      return { section, name: HOMEPAGE_RUBRIC_NAMES[slug], image };
    }),
  );
  const editorialRubrics = rubricCandidates.filter((candidate) => candidate !== null);
  const latestStories = publicArticles.items
    .filter(
      (article) =>
        hasUsableEditorialPhoto(article) &&
        Boolean(article.kanal && channelNames.has(article.kanal)),
    )
    .slice(0, 5)
    .map((article) => ({ article, channelName: channelNames.get(article.kanal!)! }));
  const jsonLd = buildHomeJsonLd({ url: SITE.url, name: HOME_SHARE_TITLE, description: HOME_SHARE_DESCRIPTION });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <h1 className="sr-only">
        {SITE.name}: {SITE.tagline}
      </h1>
      {home.hero ? (
        <HeroArticle article={home.hero} />
      ) : (
        <section className="container-site py-12 md:py-16" aria-label="Beranda SUMENEP">
          <div className="max-w-2xl border-b border-border pb-8">
            <p className="headline-secondary text-[var(--color-text-primary)]">
              Redaksi sedang menyiapkan laporan terbaru.
            </p>
            <p className="mt-2 font-sans text-base text-[var(--color-text-secondary)]">
              Berita, Catatan Sumenep, dan laporan mendalam yang diterbitkan melalui CMS akan langsung tampil di halaman ini.
            </p>
          </div>
        </section>
      )}
      <EditorialNote rubrics={editorialRubrics} />
      <EditorialLatestStories stories={latestStories} />
      <FeaturedArticles articles={home.featured} />
      <RubricBands bands={home.rubricBands} />
      <LatestArticles articles={home.latest} rubrics={rubrics} />
    </>
  );
}
