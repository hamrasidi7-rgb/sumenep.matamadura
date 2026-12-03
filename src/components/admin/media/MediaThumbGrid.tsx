"use client";

import { Check, Trash2 } from "lucide-react";

// Shared thumbnail grid used by the Media Library page and the photo picker.

export interface MediaThumb {
  id: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Primary identity shown under the thumbnail (photo title, falling back to original filename). */
  title?: string;
  /** Secondary subtle text under the primary title (e.g. original filename). */
  subtitle?: string;
  /** Legacy fallback label if title is not supplied. */
  label?: string;
  /** Small overlay in the top-left corner (e.g. usage badge). */
  badge?: React.ReactNode;
}

export function MediaThumbGrid({
  items,
  selectedIds,
  onSelect,
  onActivate,
  onDelete,
  aspect = "square",
  dense = false,
}: {
  items: MediaThumb[];
  selectedIds: readonly string[];
  onSelect: (id: string) => void;
  /** Double-click / Enter shortcut (e.g. "use this photo now"). */
  onActivate?: (id: string) => void;
  /** Opens delete confirmation / usage-check dialog for the thumbnail. */
  onDelete?: (id: string) => void;
  aspect?: "square" | "featured";
  dense?: boolean;
}) {
  return (
    <ul
      className={`grid gap-3 ${
        dense ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5"
      }`}
    >
      {items.map((item) => {
        const selected = selectedIds.includes(item.id);
        const primaryLabel = item.title?.trim() || item.label?.trim() || item.alt?.trim() || `Foto ${item.width}×${item.height}`;
        const ariaName = [primaryLabel, item.subtitle].filter(Boolean).join(" · ");
        return (
          <li key={item.id} className="group/card relative min-w-0">
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              onDoubleClick={onActivate ? () => onActivate(item.id) : undefined}
              aria-pressed={selected}
              aria-label={ariaName}
              title={ariaName}
              className="group block w-full text-left"
            >
              <span
                className={`relative block overflow-hidden rounded-lg bg-warm ring-offset-2 ring-offset-paper transition-all ${
                  aspect === "featured" ? "aspect-[16/10]" : "aspect-square"
                } ${selected ? "ring-2 ring-brand" : "ring-1 ring-line group-hover:ring-ink/30"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.src}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                {item.badge && <span className="absolute top-1.5 left-1.5">{item.badge}</span>}
                {selected && (
                  <span
                    className={`absolute bottom-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-brand text-white shadow`}
                  >
                    <Check className="size-3.5" aria-hidden />
                  </span>
                )}
              </span>
              <span className="mt-1.5 block truncate px-0.5 text-xs font-medium text-ink">
                {primaryLabel}
              </span>
              {item.subtitle && item.subtitle !== primaryLabel && (
                <span className="block truncate px-0.5 text-[11px] text-muted" title={item.subtitle}>
                  {item.subtitle}
                </span>
              )}
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.id);
                }}
                aria-label={`Hapus foto ${primaryLabel}`}
                title="Hapus foto"
                className="absolute top-1.5 right-1.5 z-10 flex size-7 items-center justify-center rounded-md bg-ink/75 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-brand-deep focus-visible:bg-brand-deep focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
