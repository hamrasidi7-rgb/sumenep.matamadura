"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

// Metadata editor for photos (Judul Foto, Alt, Caption, Kredit, and optionally Folder).
// Shared by the Media Library detail view, the photo picker (both Upload and Library tabs),
// and the featured-image panel.

export interface MediaMetaValue {
  title: string;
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
  alwaysOpen = false,
  titleRequired = false,
  titleError = null,
  onFieldsBlur,
  footer,
  title = "Metadata foto",
}: {
  value: MediaMetaValue;
  onChange: (next: MediaMetaValue) => void;
  folders?: { id: string; name: string }[];
  folderId?: string;
  onFolderChange?: (folderId: string) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  /** Renders fields permanently expanded (used on the Upload tab). */
  alwaysOpen?: boolean;
  /** Marks Nama/Judul Foto as required. */
  titleRequired?: boolean;
  /** Inline validation message for Nama/Judul Foto. */
  titleError?: string | null;
  /** Called when focus leaves the fieldset (used for save-on-blur). */
  onFieldsBlur?: () => void;
  footer?: React.ReactNode;
  title?: string;
}) {
  const [open, setOpen] = useState(defaultOpen || alwaysOpen);
  const isOpen = alwaysOpen || open;
  const filled = [value.title, value.alt, value.caption, value.credit].filter((v) => v.trim()).length;
  const status = !value.title.trim()
    ? "Judul belum diisi"
    : !value.alt.trim()
      ? "Alt belum diisi"
      : `${filled}/4 terisi`;

  const fieldsBody = (
    <fieldset
      className={`space-y-2.5 ${alwaysOpen ? "p-3" : "border-t border-line px-3 pt-2.5 pb-3"}`}
      disabled={disabled}
      onBlur={(e) => {
        if (!onFieldsBlur) return;
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        onFieldsBlur();
      }}
    >
      <label className="block text-xs font-semibold text-ink">
        Nama/Judul Foto{" "}
        {titleRequired ? (
          <span className="text-brand-deep">* (wajib)</span>
        ) : (
          <span className="font-normal text-muted">(identitas utama di Media Library)</span>
        )}
        <input
          value={value.title}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
          maxLength={255}
          required={titleRequired}
          aria-invalid={Boolean(titleError)}
          placeholder="Contoh: Rapat Paripurna DPRD Sumenep"
          className={`admin-input mt-1 min-h-10 text-sm ${titleError ? "border-brand-deep ring-1 ring-brand-deep/30" : ""}`}
        />
        {titleError && (
          <span className="mt-1 block text-xs font-normal text-brand-deep" role="alert">
            {titleError}
          </span>
        )}
      </label>
      <label className="block text-xs font-semibold text-ink">
        Teks Alternatif / Alt <span className="font-normal text-muted">(opsional)</span>
        <input
          value={value.alt}
          onChange={(e) => onChange({ ...value, alt: e.target.value })}
          maxLength={500}
          placeholder="Jelaskan isi foto secara singkat"
          className="admin-input mt-1 min-h-10 text-sm"
        />
      </label>
      <label className="block text-xs font-semibold text-ink">
        Keterangan Foto / Caption <span className="font-normal text-muted">(opsional)</span>
        <input
          value={value.caption}
          onChange={(e) => onChange({ ...value, caption: e.target.value })}
          maxLength={500}
          placeholder="Keterangan singkat yang tampil di bawah foto"
          className="admin-input mt-1 min-h-10 text-sm"
        />
      </label>
      <label className="block text-xs font-semibold text-ink">
        Kredit Foto / Sumber <span className="font-normal text-muted">(opsional)</span>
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
      <p className="admin-help">
        Judul foto menjadi identitas utama di Media Library. Alt membantu aksesibilitas &amp; SEO; caption dan kredit tampil di bawah foto bila diisi.
      </p>
      {footer}
    </fieldset>
  );

  if (alwaysOpen) {
    return <div className="rounded-lg border border-line bg-paper">{fieldsBody}</div>;
  }

  return (
    <div className="rounded-lg border border-line bg-paper">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm"
      >
        <span className="font-semibold text-ink">{title}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span className={!value.title.trim() || !value.alt.trim() ? "text-amber-700" : ""}>{status}</span>
          <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {isOpen && fieldsBody}
    </div>
  );
}
