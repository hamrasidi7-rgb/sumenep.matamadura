// schema.org JSON-LD for an article page: NewsArticle (publisher Mata Madura, logo)
// plus BreadcrumbList Mata Madura > Sumenep > rubrik/kanal > article. Restored from the
// VPS release of 29 Nov 2026 (Google News / rich results). Every URL goes through
// resolveSiteUrl so the /sumenep subfolder is kept exactly once.

import { truncateSocialDescription } from "@/lib/article-social";
import { resolveSiteUrl } from "@/lib/base-path";
import type { ArticleView } from "@/lib/content";

export interface JsonLdSite {
  url: string;
  description: string;
}

const PUBLISHER_LOGO_URL = "https://matamaduranews.com/wp-content/uploads/2026/03/cropped-Logo-Mata-Madura-1.jpg";

export function buildArticleJsonLd(article: ArticleView, site: JsonLdSite) {
  const canonicalPath = article.seo?.canonicalUrl?.trim() || `/artikel/${article.slug}`;
  const articleUrl = resolveSiteUrl(canonicalPath, site.url);
  const imageUrl = resolveSiteUrl(article.hero.src || "/og-default.png", site.url);
  const authorUrl = resolveSiteUrl(`/penulis/${article.author.slug}`, site.url);
  const description = truncateSocialDescription(
    article.seo?.description?.trim() || article.standfirst?.trim() || site.description,
    160,
  );

  const breadcrumbs: Array<Record<string, unknown>> = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Mata Madura",
      item: "https://matamaduranews.com/",
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Sumenep",
      item: site.url,
    },
  ];

  if (article.section) {
    breadcrumbs.push({
      "@type": "ListItem",
      position: 3,
      name: article.section.name,
      item: resolveSiteUrl(`/${article.section.kind}/${article.section.slug}`, site.url),
    });
  }

  breadcrumbs.push({
    "@type": "ListItem",
    position: breadcrumbs.length + 1,
    name: article.title,
    item: articleUrl,
  });

  const newsArticle: Record<string, unknown> = {
    "@type": "NewsArticle",
    "@id": `${articleUrl}#article`,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
    url: articleUrl,
    headline: article.title,
    description,
    inLanguage: "id-ID",
    datePublished: article.publishedAt,
    dateModified: article.updatedAt || article.publishedAt,
    articleSection: article.section?.name ?? "Sumenep",
    image: [
      {
        "@type": "ImageObject",
        url: imageUrl,
        width: article.hero.width || 1200,
        height: article.hero.height || 750,
      },
    ],
    author: {
      "@type": "Person",
      name: article.author.name,
      url: authorUrl,
    },
    publisher: {
      "@type": "NewsMediaOrganization",
      "@id": "https://matamaduranews.com/#organization",
      name: "Mata Madura",
      url: "https://matamaduranews.com",
      logo: {
        "@type": "ImageObject",
        url: PUBLISHER_LOGO_URL,
        width: 217,
        height: 45,
      },
    },
    isAccessibleForFree: true,
  };

  if (article.tags && article.tags.length > 0) {
    newsArticle.keywords = article.tags.join(", ");
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      newsArticle,
      {
        "@type": "BreadcrumbList",
        "@id": `${articleUrl}#breadcrumb`,
        itemListElement: breadcrumbs,
      },
    ],
  };
}

/** Serialises JSON-LD for a <script> tag; "<" is escaped so content can never close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
