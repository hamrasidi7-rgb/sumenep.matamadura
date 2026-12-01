"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

// Compact, collapsible "Keterangan foto" settings (alt, caption, credit and
// optionally folder). Shared by the Media Library detail view, the photo
// picker and the featured-image panel. Every field is optional.

export interface MediaMetaValue {
  alt: string;
  caption: string;
  credit: string;
}

export function MediaMetaDisclosure({
  value,
  onChange,
  folders,
  folderId,
  onFolderChange,
  disabled = false,
  defaultOpen = false,
  onFieldsBlur,
  footer,
  title = "Keterangan foto",
}: {
  value: MediaMetaValue;
  onChange: (next: MediaMetaValue) => void;
  folders?: { id: string; name: string }[];
  folderId?: string;
  onFolderChange?: (folderId: string) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  /** Called when focus leaves the fieldset (used for save-on-blur). */
  onFieldsBlur?: () => void;
  footer?: React.ReactNode;
  title?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const filled = [value.alt, value.caption, value.credit].filter((v) => v.trim()).length;
  const status = !value.alt.trim() ? "Alt belum diisi" : `${filled}/3 terisi`;

  return (
    <div className="rounded-lg border border-line bg-paper">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm"
      >
        <span className="font-semibold text-ink">
          {title} <span className="font-normal text-muted">(opsional)</span>
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span className={!value.alt.trim() ? "text-amber-700" : ""}>{status}</span>
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {open && (
        <fieldset
          className="space-y-2.5 border-t border-line px-3 pt-2.5 pb-3"
          disabled={disabled}
          onBlur={(e) => {
            if (!onFieldsBlur) return;
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            onFieldsBlur();
          }}
        >
          <label className="block text-xs font-semibold text-ink">
            Teks alternatif (alt)
            <input
              value={value.alt}
              onChange={(e) => onChange({ ...value, alt: e.target.value })}
              maxLength={500}
              placeholder="Jelaskan isi foto secara singkat"
              className="admin-input mt-1 min-h-10 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Caption
            <input
              value={value.caption}
              onChange={(e) => onChange({ ...value, caption: e.target.value })}
              maxLength={500}
              className="admin-input mt-1 min-h-10 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Kredit foto
            <input
              value={value.credit}
              onChange={(e) => onChange({ ...value, credit: e.target.value })}
              maxLength={200}
              placeholder="Foto: …"
              className="admin-input mt-1 min-h-10 text-sm"
            />
          </label>
          {folders && onFolderChange && folders.length > 0 && (
            <label className="block text-xs font-semibold text-ink">
              Folder
              <select
                value={folderId ?? ""}
                onChange={(e) => onFolderChange(e.target.value)}
                className="admin-input mt-1 min-h-10 text-sm"
              >
                <option value="">Tanpa folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="admin-help">Alt membantu pembaca tunanetra &amp; SEO. Caption dan kredit tampil di bawah foto bila diisi.</p>
          {footer}
        </fieldset>
      )}
    </div>
  );
}
