import Link from "next/link";

import { MediaImage } from "@/components/ui/MediaImage";
import { sectionHref } from "@/content/sections";
import type { MediaAsset, Section } from "@/content/types";
import { withBasePath } from "@/lib/base-path";
import { formatDate } from "@/lib/format";
import type { ArticleView } from "@/lib/content";

type EditorialRubric = { section: Section; name: string; image: MediaAsset };
type EditorialLatestStory = { article: ArticleView; channelName: string };

/** The single homepage box for SUMENEP's six editorial perspective channels. */
export function EditorialNote({ rubrics = [] }: { rubrics: EditorialRubric[] }) {
  return (
    <section aria-labelledby="membaca-sumenep-perspektif" className="container-site mt-6 md:mt-8 xl:mt-10">
      <div className="rounded-[20px] border border-[#efe4d8] bg-[#fffaf3] p-3 shadow-[0_2px_12px_rgb(23_23_23/0.08)] md:p-5">
        <header className="mb-4 flex items-center gap-3 border-b border-[#eaded2] pb-3 md:mb-5 md:gap-4 md:pb-4">
          <span className="flex size-12 shrink-0 items-center justify-center md:size-16" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- decorative local lighthouse SVG */}
            <img
              src={withBasePath("/illustrations/mercusuar.svg")}
              alt=""
              width={160}
              height={120}
              className="h-auto w-full"
            />
          </span>
          <span aria-hidden className="h-10 w-px shrink-0 bg-[#c51f3a] md:h-12" />
          <span className="min-w-0">
            <h2
              id="membaca-sumenep-perspektif"
              className="headline-secondary text-[#a91d32] uppercase max-md:text-[16px] max-md:leading-[19px] max-md:font-medium"
            >
              <span className="max-md:block max-md:whitespace-nowrap">Membaca Sumenep</span>{" "}
              <span className="max-md:block max-md:whitespace-nowrap">dari Perspektif</span>
            </h2>
            <span aria-hidden className="mt-2 block h-[3px] w-12 rounded-full bg-[#c51f3a] md:mt-2.5 md:w-16" />
          </span>
        </header>

        {rubrics.length > 0 && (
          <ul
            data-perspective-grid=""
            className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4"
          >
            {rubrics.map(({ section, name, image }) => (
              <li key={`${section.kind}-${section.slug}`} data-perspective-channel={section.slug}>
                <Link
                  href={sectionHref(section)}
                  className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a91d32]"
                >
                  <MediaImage
                    media={image}
                    ratio="16/9"
                    sizes="(max-width: 767px) 46vw, 31vw"
                    className="w-full rounded-xl shadow-[0_2px_8px_rgb(23_23_23/0.10)] transition duration-200 group-hover:shadow-[0_5px_14px_rgb(23_23_23/0.16)]"
                  />
                  <span className="headline-small mt-2 block text-[#8f1b30] transition-colors group-hover:text-[#c51f3a] md:mt-2.5">
                    {name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Latest public articles, rendered immediately after the rubric box. */
export function EditorialLatestStories({ stories = [] }: { stories: EditorialLatestStory[] }) {
  if (stories.length === 0) return null;

  return (
    <ul className="container-site mt-3 divide-y divide-[#e8e1db] md:mt-4">
      {stories.map(({ article, channelName }) => (
        <li key={article.slug}>
          <Link
            href={`/artikel/${article.slug}`}
            className="group flex items-center gap-3 py-3 md:gap-5 md:py-4"
          >
            <MediaImage
              media={article.hero}
              ratio="16/9"
              sizes="(max-width: 767px) 112px, 192px"
              className="w-28 shrink-0 rounded-lg md:w-48"
            />
            <span className="min-w-0 flex-1">
              <span className="headline-small line-clamp-2 block text-[#191919] transition-colors group-hover:text-[#a91d32]">
                {article.title}
              </span>
              <span className="editorial-meta mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#666] md:mt-2">
                <span className="font-semibold text-[#a91d32]">{channelName}</span>
                <span aria-hidden className="text-[#aaa]">|</span>
                <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
