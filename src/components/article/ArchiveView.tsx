import Link from "next/link";

import { ArticleRow } from "@/components/article/ArticleRow";
import { Pagination } from "@/components/article/Pagination";
import type { ArticleView, Paginated } from "@/lib/content";

/** Shared layout for kanal, rubrik, penulis, terbaru, pilihan and search results. */
export function ArchiveView({
  eyebrow,
  title,
  description,
  result,
  basePath,
  query,
  empty = "Belum ada tulisan di sini.",
  showSection = true,
  variant = "default",
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  result: Paginated<ArticleView>;
  basePath: string;
  query?: Record<string, string>;
  empty?: string;
  showSection?: boolean;
  variant?: "default" | "category";
  children?: React.ReactNode;
}) {
  const isCategory = variant === "category";

  return (
    <div className="container-site pt-8 md:pt-12">
      <header className="max-w-3xl text-left">
        <nav aria-label="Breadcrumb" className="meta">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="link-underline inline-block py-1">
                Beranda
              </Link>
            </li>
            {eyebrow && (
              <>
                <li aria-hidden="true">{isCategory ? "›" : "/"}</li>
                <li>{eyebrow}</li>
              </>
            )}
          </ol>
        </nav>
        {isCategory ? (
          <h1
            data-category-badge=""
            className="mt-3 inline-block rounded-[6px] bg-[var(--color-primary)] px-3.5 py-2 font-sans text-[18px] leading-none font-bold tracking-[0.06em] text-white uppercase sm:text-[22px] md:mt-3.5 md:px-4 md:py-2.5 md:text-[26px]"
          >
            {title}
          </h1>
        ) : (
          <>
            <h1 className="headline-main mt-3">{title}</h1>
            {description && <p className="editorial-lead mt-3">{description}</p>}
          </>
        )}
        {children}
      </header>

      <div
        className={
          isCategory
            ? "mt-6 md:mt-8 xl:max-w-[52rem]"
            : "mt-6 border-t-2 border-ink md:mt-10 xl:max-w-[52rem]"
        }
      >
        {result.items.length === 0 ? (
          <p className="py-10 font-serif text-lg text-muted">{empty}</p>
        ) : (
          <ul>
            {result.items.map((a) => (
              <li
                key={a.slug}
                className={
                  isCategory
                    ? "border-b border-line py-5 first:pt-0 md:py-7 md:first:pt-0"
                    : "border-b border-line py-5 md:py-7"
                }
              >
                <ArticleRow article={a} headingLevel={2} showSection={showSection} />
              </li>
            ))}
          </ul>
        )}
        <Pagination basePath={basePath} page={result.page} totalPages={result.totalPages} query={query} />
      </div>
    </div>
  );
}
