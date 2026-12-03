import Link from "next/link";

import { sectionHref } from "@/content/sections";
import { MediaImage } from "@/components/ui/MediaImage";
import type { ArticleView } from "@/lib/content";
import { formatDate, readingLabel } from "@/lib/format";

/**
 * Featured Story (Berita Utama) — Split Editorial Hero (inspirasi Mata Madura).
 * - Desktop (>= 1024px): dua kolom horizontal 60:40 (foto kiri 16:10, teks kanan).
 * - Tablet & Mobile (< 1024px): satu kolom responsif (foto di atas, teks di bawah).
 */
export function HeroArticle({ article }: { article: ArticleView }) {
  const href = `/artikel/${article.slug}`;

  return (
    <article
      aria-labelledby="berita-utama"
      data-hero-layout="split-editorial"
      className="w-full bg-[var(--color-bg)]"
    >
      <div className="mx-auto w-full max-w-[75rem] md:px-8 md:pt-7 lg:pt-9 xl:px-10 xl:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center lg:gap-10 xl:gap-12">
          {/* Kolom kiri (60% di desktop, atas di mobile/tablet): Foto utama */}
          <div className="w-full min-w-0">
            <Link
              href={href}
              aria-label={`Baca artikel: ${article.title}`}
              className="group block overflow-hidden md:rounded-[var(--radius-media)]"
            >
              <MediaImage
                media={article.hero}
                ratio="16/10"
                eager
                rounded={false}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.015] md:rounded-[var(--radius-media)]"
                sizes="(min-width: 1280px) 690px, (min-width: 1024px) 58vw, (min-width: 768px) 92vw, 100vw"
              />
            </Link>
          </div>

          {/* Kolom kanan (40% di desktop, bawah di mobile/tablet): Kategori, judul serif, lead sans, metadata */}
          <div className="min-w-0 px-5 pt-5 sm:pt-6 md:px-0 md:pt-7 lg:py-2">
            {article.section && (
              <Link
                href={sectionHref(article.section)}
                className="editorial-label link-underline inline-block text-[var(--color-primary)] tracking-[0.08em]"
              >
                {article.section.name}
              </Link>
            )}

            <h2
              id="berita-utama"
              className="mt-2 font-display text-[28px] leading-[1.14] font-semibold tracking-[-0.02em] text-[#171717] [text-wrap:balance] sm:mt-2.5 sm:text-[32px] md:text-[35px] lg:text-[36px] lg:leading-[1.12] xl:text-[40px]"
            >
              <Link href={href} className="transition-colors hover:text-brand-deep">
                {article.title}
              </Link>
            </h2>

            {article.standfirst && (
              <p className="mt-3 font-sans text-[15.5px] leading-[1.6] font-normal text-[#3B3B38] sm:mt-3.5 sm:text-[16.5px] lg:mt-4 lg:line-clamp-4 lg:text-[16px] xl:text-[17px]">
                {article.standfirst}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[13px] leading-[1.4] text-[var(--color-muted)] lg:mt-5">
              <time dateTime={article.publishedAt} className="whitespace-nowrap">
                {formatDate(article.publishedAt)}
              </time>
              <span aria-hidden className="text-[#A3A39E] select-none">
                ·
              </span>
              <Link
                href={`/penulis/${article.author.slug}`}
                className="link-underline font-medium text-[var(--color-text-primary)]"
              >
                {article.author.name}
              </Link>
              <span aria-hidden className="text-[#A3A39E] select-none">
                ·
              </span>
              <span className="whitespace-nowrap">{readingLabel(article.readingMinutes)}</span>
            </div>
          </div>
        </div>

        {/* Divider tipis pemisah ke section berikutnya */}
        <div className="mx-5 mt-7 border-b border-border sm:mt-8 md:mx-0 md:mt-10 lg:mt-11" />
      </div>
    </article>
  );
}
