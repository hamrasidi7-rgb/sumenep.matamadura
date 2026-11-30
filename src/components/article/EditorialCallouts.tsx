import type { BoxTone, DividerVariant, FactBoxTone, LargeStatementTone } from "@/lib/editorial-tokens";

export function LargeStatement({
  headline,
  description,
  source,
  tone = "brand",
}: {
  headline: string;
  description?: string;
  source?: string;
  tone?: LargeStatementTone;
}) {
  const wrap =
    tone === "cream"
      ? "rounded-lg border border-[#E6DFD3] bg-[#FAF6F0] px-6 py-8 md:px-8 md:py-10"
      : "border-y border-[#DEDAD4] py-7 md:py-9";
  const accent = tone === "ink" ? "text-[#171717]" : "text-[#A61B2B]";

  return (
    <aside className={`clear-both my-10 text-center ${wrap}`} data-block="large-statement">
      <p className={`headline-main text-balance ${accent}`}>
        {headline}
      </p>
      {description && (
        <p className="editorial-lead mx-auto mt-3">
          {description}
        </p>
      )}
      {source && (
        <p className="editorial-label mt-3 font-medium text-[#62666D]">
          {source}
        </p>
      )}
    </aside>
  );
}

const FACT_TONES: Record<FactBoxTone, string> = {
  cream: "border-[#E6DFD3] border-l-[#A61B2B] bg-[#FAF6F0]",
  mist: "border-[#E5E7EB] border-l-[#171717] bg-[#F4F5F6]",
  blush: "border-[#EBD5CE] border-l-[#A61B2B] bg-[#F8EFEC]",
};

export function FactBox({
  title,
  items,
  source,
  tone = "cream",
}: {
  title: string;
  items: string[];
  source?: string;
  tone?: FactBoxTone;
}) {
  return (
    <aside className={`clear-both my-9 rounded-r-lg border border-l-4 p-5 md:p-6 ${FACT_TONES[tone]}`} data-block="fact-box">
      <p className="editorial-label text-[#A61B2B]">
        Kotak Fakta
      </p>
      <h3 className="headline-secondary mt-1 text-[#252525]">
        {title}
      </h3>
      {items.length > 0 && (
        <ul className="mt-3.5 space-y-2 border-t border-black/10 pt-3.5 font-sans text-[0.9375rem] leading-[1.55] text-[#252525] md:text-[1rem]">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[#A61B2B]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
      {source && (
        <p className="editorial-meta mt-3.5 text-[#62666D]">
          Sumber: {source}
        </p>
      )}
    </aside>
  );
}

const CALLOUT_TONES: Record<BoxTone, { box: string; label: string; title: string; body: string }> = {
  cream: {
    box: "border-[#E6DFD3] border-l-[#A61B2B] bg-[#FAF6F0]",
    label: "text-[#A61B2B]",
    title: "text-[#252525]",
    body: "text-[#252525]",
  },
  blush: {
    box: "border-[#EBD5CE] border-l-[#A61B2B] bg-[#F8EFEC]",
    label: "text-[#8A1523]",
    title: "text-[#252525]",
    body: "text-[#252525]",
  },
  mist: {
    box: "border-[#E5E7EB] border-l-[#62666D] bg-[#F4F5F6]",
    label: "text-[#62666D]",
    title: "text-[#252525]",
    body: "text-[#252525]",
  },
  dark: {
    box: "border-[#171717] border-l-[#A61B2B] bg-[#171717]",
    label: "text-[#F8C4BD]",
    title: "text-white",
    body: "text-white/90",
  },
};

export function CalloutBox({
  label,
  title,
  body,
  tone = "cream",
}: {
  label?: string;
  title?: string;
  body: string;
  tone?: BoxTone;
}) {
  const theme = CALLOUT_TONES[tone];
  return (
    <aside className={`clear-both my-9 rounded-r-lg border border-l-4 p-5 md:p-6 ${theme.box}`} data-block="callout">
      {label && (
        <p className={`editorial-label mb-1 ${theme.label}`}>
          {label}
        </p>
      )}
      {title && (
        <h3 className={`headline-small ${theme.title}`}>
          {title}
        </h3>
      )}
      {body && (
        <p className={`${title ? "mt-2" : ""} editorial-summary whitespace-pre-line ${theme.body}`}>
          {body}
        </p>
      )}
    </aside>
  );
}

export function EditorialDivider({ variant = "editorial" }: { variant?: DividerVariant }) {
  if (variant === "dots") {
    return (
      <div className="clear-both my-10 text-center font-display text-lg tracking-[0.65em] text-[#A61B2B]" role="separator" aria-hidden>
        •••
      </div>
    );
  }
  if (variant === "subtle") {
    return <hr className="clear-both my-10 border-0 border-t border-[#DEDAD4]" />;
  }
  return <hr className="clear-both mx-auto my-10 w-24 border-0 border-t-2 border-[#A61B2B]/65" />;
}
