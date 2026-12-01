"use client";

import { ImagePlus, Loader2, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { FocalPointPicker } from "@/components/admin/media/FocalPointPicker";
import { MediaDropzone } from "@/components/admin/media/MediaDropzone";
import { MediaMetaDisclosure, type MediaMetaValue } from "@/components/admin/media/MediaMetaDisclosure";
import { MediaThumbGrid } from "@/components/admin/media/MediaThumbGrid";
import { UploadQueueList, useUploadQueue } from "@/components/admin/media/UploadQueue";
import { checkImageFile, cropMediaToFeatured, uploadMediaFile } from "@/components/admin/media/upload-client";
import { withBasePath } from "@/lib/base-path";
import { assessFeaturedImage, FEATURED_IMAGE_LABEL, type MediaUploadPreset } from "@/lib/media-crop";
import type { MediaDto } from "@/server/media/service";

// Shared photo picker (featured image, body images, gallery, OG image, author
// photo, site settings). Two tabs:
//   - "Media Library": thumbnails straight away, click to preview, then
//     "Gunakan Gambar" (double-click = use immediately).
//   - "Unggah Foto": drag-and-drop or file button â†’ preview â†’ "Gunakan Gambar".
// Metadata is optional and collapsed. With the 1200 Ã— 750 crop, the original
// is uploaded first (kept in the library) and a cropped copy is created from it.

type Tab = "library" | "upload";
const EMPTY_META: MediaMetaValue = { alt: "", caption: "", credit: "" };

export function MediaPicker({
  title = "Pilih gambar",
  multiple,
  preset = "default",
  onDone,
}: {
  title?: string;
  multiple: boolean;
  preset?: MediaUploadPreset;
  onDone: (chosen: MediaDto[] | null) => void;
}) {
  const isFeatured = preset === "featured";
  const [tab, setTab] = useState<Tab>("library");
  const [items, setItems] = useState<MediaDto[]>([]);
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [folderFilter, setFolderFilter] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Single-photo upload
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState(isFeatured);
  const [focal, setFocal] = useState({ focalX: 50, focalY: 50 });
  const [meta, setMeta] = useState<MediaMetaValue>(EMPTY_META);
  const [folderId, setFolderId] = useState("");
  const [uploading, setUploading] = useState(false);

  // Multi-photo upload (gallery): straight to the library, then selected.
  const queue = useUploadQueue({
    onUploaded: (media) => {
      setItems((current) => [media, ...current.filter((m) => m.id !== media.id)]);
      setSelected((current) => [...current.filter((x) => x !== media.id), media.id]);
    },
    onBatchDone: (summary) => {
      if (summary.uploaded.length > 0) setTab("library");
    },
  });

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams({ limit: "60", q: query });
        if (folderFilter) sp.set("folder", folderFilter);
        const res = await fetch(withBasePath(`/api/admin/media?${sp.toString()}`), { signal: controller.signal });
        const body = await res.json();
        if (res.ok) {
          setItems(body.media as MediaDto[]);
          if (Array.isArray(body.folders)) setFolders(body.folders as { id: string; name: string }[]);
        } else {
          setError(body.error ?? "Gagal memuat foto.");
        }
      } catch {
        if (!controller.signal.aborted) setError("Gagal memuat foto.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, folderFilter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  const chooseFile = useCallback(
    (next: File | null) => {
      setError(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (!next) {
        setFile(null);
        setPreviewUrl(null);
        setNaturalSize(null);
        return;
      }
      const problem = checkImageFile(next);
      if (problem) {
        setError(problem);
        return;
      }
      const url = URL.createObjectURL(next);
      setFile(next);
      setPreviewUrl(url);
      setNaturalSize(null);
      setFocal({ focalX: 50, focalY: 50 });
      const img = new Image();
      img.onload = () => setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      img.src = url;
    },
    [previewUrl],
  );

  function handleFiles(files: File[]) {
    setTab("upload");
    if (multiple) queue.enqueue(files);
    else chooseFile(files[0] ?? null);
  }

  function toggle(id: string) {
    setSelected((current) =>
      multiple ? (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]) : current[0] === id ? [] : [id],
    );
  }

  async function submitUpload() {
    if (!file) {
      setError("Pilih foto terlebih dahulu.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const original = await uploadMediaFile(file, { ...meta, folderId: folderId || null });
      if (!crop) {
        onDone([original.media]);
        return;
      }
      const cropped = await cropMediaToFeatured(original.media.id, focal);
      onDone([cropped.media]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah foto.");
    } finally {
      setUploading(false);
    }
  }

  const chosen = selected.map((id) => items.find((m) => m.id === id)).filter((m): m is MediaDto => Boolean(m));
  const focus = chosen[chosen.length - 1] ?? null;
  const focusAssessment = focus && isFeatured ? assessFeaturedImage(focus.width, focus.height) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !uploading) onDone(null);
      }}
    >
      <div className="flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-paper shadow-2xl sm:h-[86dvh] sm:rounded-2xl">
        {/* Header + tabs */}
        <div className="border-b border-line px-4 pt-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            <button type="button" onClick={() => onDone(null)} aria-label="Tutup" className="admin-icon-button">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div className="flex gap-1" role="tablist">
              {(
                [
                  ["library", "Media Library"],
                  ["upload", "Unggah Foto"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`admin-tab ${tab === value ? "admin-tab-active" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {isFeatured && (
              <p className="hidden pb-2 text-xs text-muted sm:block">
                Rekomendasi <strong className="font-semibold text-ink">{FEATURED_IMAGE_LABEL}</strong>
              </p>
            )}
          </div>
        </div>

        {isFeatured && (
          <p className="border-b border-line bg-warm/60 px-4 py-1.5 text-xs text-muted sm:hidden">
            Rekomendasi <strong className="font-semibold text-ink">{FEATURED_IMAGE_LABEL}</strong>
          </p>
        )}

        {error && (
          <p className="mx-4 mt-3 rounded-md bg-blush px-3 py-2 text-sm text-brand-deep sm:mx-5" role="alert">
            {error}
          </p>
        )}

        {tab === "library" ? (
          <div className="flex min-h-0 flex-1">
            <div
              className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!e.dataTransfer.files.length) return;
                e.preventDefault();
                handleFiles(Array.from(e.dataTransfer.files));
              }}
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative block flex-1">
                  <span className="sr-only">Cari foto</span>
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama file atau keteranganâ€¦"
                    className="admin-input min-h-10 w-full pl-9 text-sm"
                  />
                </label>
                {folders.length > 0 && (
                  <select
                    aria-label="Filter folder media"
                    value={folderFilter}
                    onChange={(e) => setFolderFilter(e.target.value)}
                    className="admin-input min-h-10 text-sm sm:w-44"
                  >
                    <option value="">Semua folder</option>
                    <option value="none">Tanpa folder</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="mt-4">
                {loading && items.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat fotoâ€¦
                  </p>
                ) : items.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-warm/50 px-6 py-12 text-center">
                    <p className="text-sm text-muted">
                      {query || folderFilter ? "Tidak ada foto yang cocok." : "Media Library masih kosong."}
                    </p>
                    <button type="button" onClick={() => setTab("upload")} className="admin-button-quiet min-h-10">
                      <ImagePlus className="size-4" aria-hidden /> Unggah Foto
                    </button>
                  </div>
                ) : (
                  <MediaThumbGrid
                    items={items.map((m) => ({ ...m, label: m.alt ? undefined : `${m.width} Ã— ${m.height}` }))}
                    selectedIds={selected}
                    onSelect={toggle}
                    onActivate={multiple ? undefined : (id) => {
                      const m = items.find((x) => x.id === id);
                      if (m) onDone([m]);
                    }}
                    aspect={isFeatured ? "featured" : "square"}
                    dense
                  />
                )}
              </div>
            </div>

            {/* Preview of the selected photo (desktop) */}
            <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-line bg-warm/40 p-4 md:block" aria-label="Pratinjau foto">
              {focus ? (
                <div className="space-y-3">
                  <div className={`overflow-hidden rounded-lg bg-paper ring-1 ring-line ${isFeatured ? "aspect-[16/10]" : "aspect-[4/3]"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={focus.src} alt={focus.alt} className={`h-full w-full ${isFeatured ? "object-cover" : "object-contain"}`} />
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-ink">{focus.alt || <span className="text-amber-700">Alt belum diisi</span>}</p>
                    {focus.caption && <p className="text-muted">{focus.caption}</p>}
                    {focus.credit && <p className="text-muted">{focus.credit}</p>}
                    <p className="text-muted tabular-nums">
                      {focus.width} Ã— {focus.height} px
                    </p>
                  </div>
                  {focusAssessment && focusAssessment.status !== "optimal" && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                      {focusAssessment.summary} Crop 16:10 bisa dilakukan setelah gambar dipakai.
                    </p>
                  )}
                  {multiple && chosen.length > 1 && <p className="text-xs text-muted">{chosen.length} foto dipilih.</p>}
                </div>
              ) : (
                <p className="text-sm text-muted">Klik foto untuk melihat pratinjau. Klik dua kali untuk langsung memakainya.</p>
              )}
            </aside>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {multiple ? (
              <div className="space-y-4">
                <MediaDropzone multiple onFiles={queue.enqueue} />
                <UploadQueueList items={queue.items} busy={queue.busy} onClear={queue.clear} />
                <p className="text-xs text-muted">Foto langsung tersimpan di Media Library dan otomatis terpilih.</p>
              </div>
            ) : !file || !previewUrl ? (
              <MediaDropzone
                onFiles={(files) => chooseFile(files[0] ?? null)}
                hint={
                  isFeatured
                    ? `Otomatis dipangkas ke ${FEATURED_IMAGE_LABEL}; titik fokus bisa diatur. File asli tetap tersimpan.`
                    : "Foto otomatis tersimpan di Media Library."
                }
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="min-w-0 space-y-2">
                  {crop ? (
                    <>
                      <FocalPointPicker
                        src={previewUrl}
                        alt={meta.alt || "Pratinjau crop 16:10"}
                        focalX={focal.focalX}
                        focalY={focal.focalY}
                        onChange={setFocal}
                        disabled={uploading}
                        naturalSize={naturalSize}
                      />
                      <p className="text-xs text-muted">Klik atau geser pada foto untuk mengatur titik fokus crop.</p>
                    </>
                  ) : (
                    <div className="overflow-hidden rounded-lg bg-warm ring-1 ring-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previewUrl} alt={meta.alt || "Pratinjau unggahan"} className="max-h-[50dvh] w-full object-contain" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="truncate font-semibold text-ink" title={file.name}>
                      {file.name}
                    </p>
                    <p className="text-muted tabular-nums">
                      {naturalSize ? `${naturalSize.width} Ã— ${naturalSize.height} px Â· ` : ""}
                      {(file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => chooseFile(null)}
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                  >
                    <RefreshCw className="size-3.5" aria-hidden /> Ganti foto
                  </button>

                  <label className="flex items-start gap-2 rounded-lg border border-line bg-paper px-3 py-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={crop}
                      onChange={(e) => setCrop(e.target.checked)}
                      disabled={uploading}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold text-ink">Crop otomatis {FEATURED_IMAGE_LABEL}</span>
                      <span className="block text-xs text-muted">File asli tetap tersimpan di Media Library.</span>
                    </span>
                  </label>

                  <MediaMetaDisclosure
                    value={meta}
                    onChange={setMeta}
                    folders={folders}
                    folderId={folderId}
                    onFolderChange={setFolderId}
                    disabled={uploading}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-line px-4 py-3 sm:px-5">
          {tab === "library" && focus && (
            <div className="flex min-w-0 items-center gap-2 md:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={focus.src} alt="" className="size-10 shrink-0 rounded bg-warm object-cover" />
              <span className="truncate text-xs text-muted tabular-nums">
                {focus.width} Ã— {focus.height} px
              </span>
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => onDone(null)} className="admin-button-quiet" disabled={uploading}>
              Batal
            </button>
            {tab === "upload" && !multiple ? (
              <button type="button" onClick={() => void submitUpload()} disabled={uploading || !file} className="admin-button">
                {uploading && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {uploading ? "Mengunggahâ€¦" : "Gunakan Gambar"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onDone(chosen)}
                disabled={!chosen.length || queue.busy}
                className="admin-button"
              >
                Gunakan Gambar{multiple && chosen.length ? ` (${chosen.length})` : ""}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
