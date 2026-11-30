import type { PullQuoteVariant } from "@/lib/editorial-tokens";

export function PullQuote({
  text,
  attribution,
  variant = "editorial",
}: {
  text: string;
  attribution?: string;
  variant?: PullQuoteVariant;
}) {
  if (variant === "framed") {
    return (
      <figure className="clear-both my-10 rounded-lg border border-[#E6DFD3] bg-[#FAF6F0] px-6 py-7 md:my-12 md:px-8" data-block="pull-quote">
        <span aria-hidden className="block font-display text-4xl leading-none font-medium text-[#A61B2B]">
          “
        </span>
        <blockquote className="mt-1">
          <p className="editorial-quote text-[#252525] italic">{text}</p>
        </blockquote>
        {attribution && <figcaption className="editorial-meta mt-3.5 text-[#62666D]">— {attribution}</figcaption>}
      </figure>
    );
  }

  if (variant === "italic") {
    return (
      <figure className="clear-both my-10 border-l-4 border-[#A61B2B] py-1 pl-5 md:my-12 md:pl-6" data-block="pull-quote">
        <blockquote>
          <p className="editorial-quote text-[#252525] italic">“{text}”</p>
        </blockquote>
        {attribution && <figcaption className="editorial-meta mt-3 text-[#62666D]">— {attribution}</figcaption>}
      </figure>
    );
  }

  return (
    <figure className="clear-both my-10 border-t-[3px] border-[#A61B2B] pt-5 md:my-12" data-block="pull-quote">
      <blockquote>
        <p className="editorial-quote text-[#252525]">“{text}”</p>
      </blockquote>
      {attribution && <figcaption className="editorial-meta mt-3 text-[#62666D]">— {attribution}</figcaption>}
    </figure>
  );
}
