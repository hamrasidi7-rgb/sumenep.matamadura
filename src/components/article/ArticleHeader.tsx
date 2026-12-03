import Link from "next/link";

import { sectionHref } from "@/content/sections";
import type { ArticleView } from "@/lib/content";

import { ArticleMetadata } from "./ArticleMetadata";
import { ShareArticle } from "./ShareArticle";

export function Breadcrumb({ article, className = "" }: { article: ArticleView; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={`meta ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-1.5">
        <li>
          <Link href="/" className="link-underline inline-block py-1">
            Beranda
          </Link>
        </li>
        {article.section && (
          <>
            <li aria-hidden="true">›</li>
            <li>
              <Link href={sectionHref(article.section)} className="link-underline inline-block py-1">
                {article.section.name}
              </Link>
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

/**
 * Header editorial artikel (ditempatkan tepat di atas foto utama & isi artikel):
 * Breadcrumb → Label Kategori Merah (tunggal) → Judul (Source Serif 4, rata kiri) →
 * Lead → Garis pemisah tipis → Metadata Penulis/Tanggal/Waktu/Estimasi Baca → Tombol Berbagi.
 * Konsisten pada template Standard, Feature, dan Spotlight.
 */
export function ArticleHeader({
  article,
  variant: _variant,
  sharePath,
}: {
  article: ArticleView;
  variant: "standard" | "feature" | "spotlight";
  sharePath: string;
}) {
  return (
    <header className="mx-auto w-full max-w-[43rem] px-[22px] pt-5 sm:px-6 md:pt-7 xl:pt-8">
      <div className="mx-auto max-w-[40rem] text-left">
        <Breadcrumb article={article} className="mb-3" />
        {article.section && (
          <Link
            href={sectionHref(article.section)}
            data-article-category=""
            className="editorial-label link-underline inline-block text-[var(--color-primary)]"
          >
            {article.section.name}
          </Link>
        )}
        <h1 className="article-title mt-2 text-left">
          {article.title}
        </h1>
        {article.standfirst && (
          <p className="article-lead text-left">
            {article.standfirst}
          </p>
        )}
        <div
          data-article-meta-bar=""
          className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 md:mt-6 md:flex-row md:items-center md:justify-between md:gap-4"
        >
          <ArticleMetadata article={article} align="left" />
          <ShareArticle path={sharePath} title={article.title} compact />
        </div>
      </div>
    </header>
  );
}
