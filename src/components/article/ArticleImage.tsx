import type { MediaAsset } from "@/content/types";
import { MediaImage } from "@/components/ui/MediaImage";
import { withBasePath } from "@/lib/base-path";

import { ImageCaption, captionText } from "./ImageCaption";

/**
 * Figure with caption + credit. The image is a button that opens the lightbox
 * (ArticleLightbox listens for [data-lightbox]), so it is keyboard accessible.
 */
export function ArticleImage({
  image,
  sizes,
  ratio,
  eager = false,
  rounded = true,
  group = "artikel",
  caption = true,
  captionVariant = "below",
  className = "",
  mediaClassName = "",
  captionClassName = "",
}: {
  image: MediaAsset;
  sizes: string;
  ratio?: string;
  eager?: boolean;
  rounded?: boolean;
  group?: string;
  caption?: boolean;
  captionVariant?: "below" | "overlay";
  className?: string;
  mediaClassName?: string;
  captionClassName?: string;
}) {
  return (
    <figure className={`${captionVariant === "overlay" ? "article-figure--caption-overlay" : ""} ${className}`}>
      <button
        type="button"
        data-lightbox=""
        data-group={group}
        data-src={withBasePath(image.fullSrc ?? image.src)}
        data-alt={image.alt}
        data-caption={captionText(image.caption, image.credit)}
        className="block w-full cursor-zoom-in"
        aria-label={`Perbesar gambar: ${image.alt}`}
      >
        <MediaImage
          media={image}
          ratio={ratio ?? `${image.width}/${image.height}`}
          sizes={sizes}
          eager={eager}
          rounded={rounded}
          className={mediaClassName}
        />
      </button>
      {caption && <ImageCaption caption={image.caption} credit={image.credit} className={captionClassName} variant={captionVariant} />}
    </figure>
  );
}
