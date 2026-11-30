/** Caption + photo credit. Credit gets a "Foto:" prefix unless it already says what it is. */
export function ImageCaption({
  caption,
  credit,
  className = "",
  variant = "below",
}: {
  caption?: string;
  credit?: string;
  className?: string;
  variant?: "below" | "overlay";
}) {
  if (!caption && !credit) return null;
  const creditText = credit && (/^(foto|ilustrasi|grafis|diolah|dok|sumber)/i.test(credit) ? credit : `Foto: ${credit}`);
  return (
    <figcaption
      className={`article-caption article-caption--${variant} ${className}`}
    >
      {caption}
      {caption && creditText ? " " : null}
      {creditText && <span>({creditText})</span>}
    </figcaption>
  );
}

export function captionText(caption?: string, credit?: string): string {
  return [caption, credit && `(${credit})`].filter(Boolean).join(" ");
}
