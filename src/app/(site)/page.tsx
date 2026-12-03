import type { Metadata } from "next";

import { EditorialLatestStories, EditorialNote } from "@/components/home/EditorialNote";
import { FeaturedArticles } from "@/components/home/FeaturedArticles";
import { HeroArticle } from "@/components/home/HeroArticle";
import { LatestArticles } from "@/components/home/LatestArticles";
import { RubricBands } from "@/components/home/RubricBands";
import { buildHomeJsonLd, jsonLdScript, PUBLISHER_LOGO_URL } from "@/lib/article-jsonld";
import { resolveSiteUrl } from "@/lib/base-path";
import { getHomepage, getSections, listArticles, type ArticleView } from "@/lib/content";
import { SITE } from "@/lib/site";
import {
  HOMEPAGE_PERSPECTIVE_CHANNELS,
  resolveHomepagePerspectiveAndFeed,
} from "@/server/homepage/perspective";

export const dynamic = "force-dynamic";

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
  const channelQueries = new Map<string, { kind: "kanal" | "rubrik"; slug: string }>();
  for (const cfg of HOMEPAGE_PERSPECTIVE_CHANNELS) {
    channelQueries.set(`${cfg.kind}:${cfg.slug}`, { kind: cfg.kind, slug: cfg.slug });
    if (cfg.fallbackChannelKey) {
      const [fbKind, fbSlug] = cfg.fallbackChannelKey.split(":") as ["kanal" | "rubrik", string];
      if ((fbKind === "kanal" || fbKind === "rubrik") && fbSlug) {
        channelQueries.set(cfg.fallbackChannelKey, { kind: fbKind, slug: fbSlug });
      }
    }
  }
  const channelArticleEntries = await Promise.all(
    [...channelQueries.entries()].map(async ([key, target]): Promise<[string, readonly ArticleView[]]> => {
      const res = await listArticles({ kind: target.kind, section: target.slug, perPage: 20 });
      return [key, res.items];
    }),
  );
  const channelArticlesByKey = new Map<string, readonly ArticleView[]>(channelArticleEntries);

  const feed = resolveHomepagePerspectiveAndFeed({
    sections,
    channelArticlesByKey,
    publicArticles: publicArticles.items,
    heroArticle: home.hero,
    featured: home.featured,
    rubricBands: home.rubricBands,
    latest: home.latest,
    maxLatestStories: 5,
  });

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
      <EditorialNote rubrics={feed.perspectiveCards} />
      <EditorialLatestStories stories={feed.latestStories} />
      <FeaturedArticles articles={feed.featured} />
      <RubricBands bands={feed.rubricBands} />
      <LatestArticles articles={feed.latest} rubrics={rubrics} />
    </>
  );
}
