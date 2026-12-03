import type { BacaJugaItem } from "@/lib/baca-juga";
import type { ArticleView } from "@/lib/content";
import { extractToc } from "@/lib/article-utils";

import { ArticleBody } from "./ArticleBody";
import { AuthorBio, ArticleTags, DemoNotice } from "./ArticleExtras";
import { ArticleGallery } from "./ArticleGallery";
import { ArticleHeader } from "./ArticleHeader";
import { ArticleHero } from "./ArticleHero";
import { ArticleLightbox } from "./ArticleLightbox";
import { ArticleTableOfContents } from "./ArticleTableOfContents";
import { ReadingProgress } from "./ReadingProgress";
import { RelatedArticles } from "./RelatedArticles";
import { ShareArticle } from "./ShareArticle";

interface Props {
  article: ArticleView;
  related: readonly BacaJugaItem[];
  bacaJugaTop?: readonly BacaJugaItem[];
  bacaJugaBottom?: readonly BacaJugaItem[];
}

const pathOf = (a: ArticleView) => `/artikel/${a.slug}`;

function Footer({ article }: { article: ArticleView }) {
  return (
    <>
      {article.gallery && article.gallery.length > 0 && <ArticleGallery title="Galeri foto" images={article.gallery} group="galeri-artikel" />}
      <ArticleTags tags={article.tags} />
      <div className="mt-6 border-t border-line pt-5">
        <ShareArticle path={pathOf(article)} title={article.title} />
      </div>
    </>
  );
}

/** A. Standard News — editorial header first, followed by featured image & body. */
export function StandardTemplate({ article, related, bacaJugaTop, bacaJugaBottom }: Props) {
  return (
    <article data-template="standard">
      <ReadingProgress />
      <ArticleHeader article={article} variant="standard" sharePath={pathOf(article)} />
      <ArticleHero article={article} variant="column" />
      <div className="mx-auto mt-6 w-full max-w-[43rem] px-[22px] sm:px-6 md:mt-8">
        <div id="isi-artikel" className="mx-auto max-w-[40rem]">
          {article.isDemo && <DemoNotice />}
          <ArticleBody blocks={article.body} bacaJugaTop={bacaJugaTop} bacaJugaBottom={bacaJugaBottom} />
          <AuthorBio author={article.author} />
          <Footer article={article} />
        </div>
      </div>
      <RelatedArticles articles={related} />
      <ArticleLightbox />
    </article>
  );
}

/** B. Editorial / Feature — editorial header first, followed by featured image, drop cap & end mark. */
export function FeatureTemplate({ article, related, bacaJugaTop, bacaJugaBottom }: Props) {
  return (
    <article data-template="feature">
      <ReadingProgress />
      <ArticleHeader article={article} variant="feature" sharePath={pathOf(article)} />
      <ArticleHero article={article} variant="wide" />
      <div className="mx-auto mt-6 w-full max-w-[43rem] px-[22px] sm:px-6 md:mt-8">
        <div id="isi-artikel" className="mx-auto max-w-[40rem]">
          {article.isDemo && <DemoNotice />}
          <ArticleBody blocks={article.body} dropCap endMark bacaJugaTop={bacaJugaTop} bacaJugaBottom={bacaJugaBottom} />
          <AuthorBio author={article.author} />
          <Footer article={article} />
        </div>
      </div>
      <RelatedArticles articles={related} />
      <ArticleLightbox />
    </article>
  );
}

/** C. Spotlight / Longform — editorial header first, followed by featured image + table of contents. */
export function SpotlightTemplate({ article, related, bacaJugaTop, bacaJugaBottom }: Props) {
  const toc = extractToc(article.body);
  return (
    <article data-template="spotlight">
      <ReadingProgress />
      <ArticleHeader article={article} variant="spotlight" sharePath={pathOf(article)} />
      <ArticleHero article={article} variant="spotlight" />
      <div className="mx-auto mt-6 w-full max-w-[75rem] px-[22px] sm:px-6 md:mt-8 md:px-8 xl:max-w-[82rem] xl:px-10">
        <div className="mx-auto max-w-[40rem] xl:grid xl:max-w-none xl:grid-cols-[minmax(0,1fr)_minmax(0,40rem)_minmax(0,1fr)] xl:gap-x-12">
          <div className="hidden xl:block">
            <div className="ml-auto h-full max-w-[15rem]">
              <ArticleTableOfContents entries={toc} variant="sidebar" />
            </div>
          </div>
          <div id="isi-artikel" className="min-w-0">
            {article.isDemo && <DemoNotice />}
            <ArticleBody
              blocks={article.body}
              bacaJugaTop={bacaJugaTop}
              bacaJugaBottom={bacaJugaBottom}
              beforeFirstHeading={
                <div className="xl:hidden">
                  <ArticleTableOfContents entries={toc} variant="inline" />
                </div>
              }
            />
            <AuthorBio author={article.author} />
            <Footer article={article} />
          </div>
          <div aria-hidden className="hidden xl:block" />
        </div>
      </div>
      <RelatedArticles articles={related} />
      <ArticleLightbox />
    </article>
  );
}

export function ArticleTemplate(props: Props) {
  switch (props.article.template) {
    case "feature":
      return <FeatureTemplate {...props} />;
    case "spotlight":
      return <SpotlightTemplate {...props} />;
    default:
      return <StandardTemplate {...props} />;
  }
}
