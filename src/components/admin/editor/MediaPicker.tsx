"use client";

import { AlertTriangle, ImagePlus, Loader2, RefreshCw, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { FocalPointPicker } from "@/components/admin/media/FocalPointPicker";
import { MediaDropzone } from "@/components/admin/media/MediaDropzone";
import { MediaMetaDisclosure, type MediaMetaValue } from "@/components/admin/media/MediaMetaDisclosure";
import { MediaThumbGrid } from "@/components/admin/media/MediaThumbGrid";
import { UploadQueueList, useUploadQueue } from "@/components/admin/media/UploadQueue";
import {
  checkImageFile,
  cropMediaToFeatured,
  deleteMediaFile,
  updateMediaMetadata,
  uploadMediaFile,
} from "@/components/admin/media/upload-client";
import { withBasePath } from "@/lib/base-path";
import { assessFeaturedImage, FEATURED_IMAGE_LABEL, type MediaUploadPreset } from "@/lib/media-crop";
import type { MediaDto, MediaUsageRef } from "@/server/media/service";

// Shared photo picker (featured image, body images, gallery, OG image, author
// photo, site settings). Two tabs:
//   - "Media Library": thumbnails with photo title as primary identity, delete
//     icon + confirmation/usage guard on every thumbnail, preview + inline
//     metadata editing, then "Gunakan Gambar".
//   - "Unggah Foto": drag-and-drop or file button → required Judul Foto +
//     optional Alt/Caption/Kredit + 1200×750 crop/focal point → "Gunakan Gambar".

type Tab = "library" | "upload";
const EMPTY_META: MediaMetaValue = { title: "", alt: "", caption: "", credit: "" };

function displayTitleOf(m: Pick<MediaDto, "title" | "originalName" | "alt" | "width" | "height">): string {
  return m.title?.trim() || m.originalName?.trim() || m.alt?.trim() || `Foto ${m.width}×${m.height}`;
}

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
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Single-photo upload
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState(isFeatured);
  const [focal, setFocal] = useState({ focalX: 50, focalY: 50 });
  const [meta, setMeta] = useState<MediaMetaValue>(EMPTY_META);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [folderId, setFolderId] = useState("");
  const [uploading, setUploading] = useState(false);

  // Inline metadata edit for selected library item
  const [editMeta, setEditMeta] = useState<MediaMetaValue>(EMPTY_META);
  const [savingMeta, setSavingMeta] = useState(false);

  // Delete confirmation / usage-guard dialog
  const [deleteTarget, setDeleteTarget] = useState<MediaDto | null>(null);
  const [deleteBlockedUsages, setDeleteBlockedUsages] = useState<MediaUsageRef[]>([]);
  const [deleting, setDeleting] = useState(false);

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (deleteTarget && !deleting) {
        setDeleteTarget(null);
        return;
      }
      if (!uploading && !deleting) onDone(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone, deleteTarget, deleting, uploading]);

  const chooseFile = useCallback(
    (next: File | null) => {
      setError(null);
      setTitleError(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (!next) {
        setFile(null);
        setPreviewUrl(null);
        setNaturalSize(null);
        setMeta(EMPTY_META);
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

  const chosen = selected.map((id) => items.find((m) => m.id === id)).filter((m): m is MediaDto => Boolean(m));
  const focus = chosen[chosen.length - 1] ?? null;
  const focusAssessment = focus && isFeatured ? assessFeaturedImage(focus.width, focus.height) : null;

  useEffect(() => {
    setEditMeta({
      title: focus?.title ?? "",
      alt: focus?.alt ?? "",
      caption: focus?.caption ?? "",
      credit: focus?.credit ?? "",
    });
  }, [focus?.id, focus?.title, focus?.alt, focus?.caption, focus?.credit]);

  async function submitUpload() {
    if (!file) {
      setError("Pilih foto terlebih dahulu.");
      return;
    }
    if (!meta.title.trim()) {
      setTitleError("Nama/Judul Foto wajib diisi sebelum menggunakan gambar.");
      setError("Nama/Judul Foto wajib diisi.");
      return;
    }
    setError(null);
    setTitleError(null);
    setUploading(true);
    try {
      const original = await uploadMediaFile(file, {
        ...meta,
        requireTitle: true,
        folderId: folderId || null,
      });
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

  async function handleSaveLibraryMeta() {
    if (!focus || savingMeta) return;
    setNotice(null);
    setSavingMeta(true);
    try {
      const updated = await updateMediaMetadata(focus.id, {
        title: editMeta.title,
        alt: editMeta.alt,
        caption: editMeta.caption,
        credit: editMeta.credit,
      });
      setItems((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
      setNotice({ tone: "success", text: `Metadata foto "${displayTitleOf(updated)}" tersimpan.` });
    } catch (e) {
      setNotice({ tone: "error", text: e instanceof Error ? e.message : "Gagal menyimpan metadata." });
    } finally {
      setSavingMeta(false);
    }
  }

  function openDeleteDialog(id: string) {
    const target = items.find((m) => m.id === id);
    if (!target) return;
    setNotice(null);
    setDeleteBlockedUsages(target.usages ?? []);
    setDeleteTarget(target);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    const res = await deleteMediaFile(target.id);
    setDeleting(false);
    if (!res.ok) {
      if (res.usages.length > 0) {
        setDeleteBlockedUsages(res.usages);
        setItems((prev) =>
          prev.map((m) => (m.id === target.id ? { ...m, usages: res.usages, totalUsages: res.usages.length } : m)),
        );
      } else {
        setDeleteTarget(null);
      }
      setNotice({ tone: "error", text: res.error });
      return;
    }
    setDeleteTarget(null);
    setDeleteBlockedUsages([]);
    setItems((prev) => prev.filter((m) => m.id !== target.id));
    setSelected((prev) => prev.filter((id) => id !== target.id));
    setNotice({ tone: "success", text: `Foto "${displayTitleOf(target)}" berhasil dihapus permanen.` });
  }

  const deleteInUse = deleteTarget ? (deleteTarget.totalUsages ?? 0) > 0 || deleteBlockedUsages.length > 0 : false;
  const activeDeleteUsages = deleteBlockedUsages.length > 0 ? deleteBlockedUsages : (deleteTarget?.usages ?? []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !uploading && !deleting && !deleteTarget) onDone(null);
      }}
    >
      <div className="relative flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-paper shadow-2xl sm:h-[86dvh] sm:rounded-2xl">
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
                  onClick={() => {
                    setError(null);
                    setTab(value);
                  }}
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

        {notice && (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={`mx-4 mt-3 rounded-md px-3 py-2 text-sm sm:mx-5 ${
              notice.tone === "error"
                ? "border border-brand/30 bg-blush text-brand-deep"
                : "border border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            {notice.text}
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
                    placeholder="Cari judul foto, nama file, atau keterangan…"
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
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat foto…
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
                    items={items.map((m) => ({
                      ...m,
                      title: m.title || m.originalName || m.alt || `${m.width} × ${m.height}`,
                      subtitle: m.title && m.originalName ? m.originalName : undefined,
                      badge:
                        (m.totalUsages ?? 0) > 0 ? (
                          <span className="rounded bg-ink/70 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                            Dipakai
                          </span>
                        ) : undefined,
                    }))}
                    selectedIds={selected}
                    onSelect={toggle}
                    onActivate={
                      multiple
                        ? undefined
                        : (id) => {
                            const m = items.find((x) => x.id === id);
                            if (m) onDone([m]);
                          }
                    }
                    onDelete={openDeleteDialog}
                    aspect={isFeatured ? "featured" : "square"}
                    dense
                  />
                )}
              </div>
            </div>

            {/* Preview & metadata inspector of the selected photo (desktop) */}
            <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-line bg-warm/40 p-4 md:block" aria-label="Pratinjau foto">
              {focus ? (
                <div className="space-y-3">
                  <div className={`overflow-hidden rounded-lg bg-paper ring-1 ring-line ${isFeatured ? "aspect-[16/10]" : "aspect-[4/3]"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={focus.src} alt={focus.alt || focus.title} className={`h-full w-full ${isFeatured ? "object-cover" : "object-contain"}`} />
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-ink">
                      {focus.title || <span className="text-amber-700">Judul foto belum diisi</span>}
                    </p>
                    {focus.originalName && (
                      <p className="truncate text-muted" title={focus.originalName}>
                        File: {focus.originalName}
                      </p>
                    )}
                    {focus.alt && <p className="text-muted">Alt: {focus.alt}</p>}
                    {focus.caption && <p className="text-muted">Caption: {focus.caption}</p>}
                    {focus.credit && <p className="text-muted">Kredit: {focus.credit}</p>}
                    <p className="text-muted tabular-nums">
                      {focus.width} × {focus.height} px
                    </p>
                  </div>
                  {focusAssessment && focusAssessment.status !== "optimal" && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                      {focusAssessment.summary} Crop 16:10 bisa dilakukan setelah gambar dipakai.
                    </p>
                  )}
                  <MediaMetaDisclosure
                    title="Edit metadata foto"
                    value={editMeta}
                    onChange={setEditMeta}
                    disabled={savingMeta}
                    footer={
                      <button
                        type="button"
                        onClick={() => void handleSaveLibraryMeta()}
                        disabled={savingMeta}
                        className="admin-button min-h-9 w-full text-xs"
                      >
                        {savingMeta ? "Menyimpan…" : "Simpan metadata"}
                      </button>
                    }
                  />
                  <button
                    type="button"
                    onClick={() => openDeleteDialog(focus.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-deep hover:underline"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Hapus foto
                  </button>
                  {multiple && chosen.length > 1 && <p className="text-xs text-muted">{chosen.length} foto dipilih.</p>}
                </div>
              ) : (
                <p className="text-sm text-muted">Klik foto untuk melihat pratinjau dan metadata. Klik dua kali untuk langsung memakainya.</p>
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
              <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="min-w-0 space-y-2">
                  {crop ? (
                    <>
                      <FocalPointPicker
                        src={previewUrl}
                        alt={meta.alt || meta.title || "Pratinjau crop 16:10"}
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
                      <img src={previewUrl} alt={meta.alt || meta.title || "Pratinjau unggahan"} className="max-h-[50dvh] w-full object-contain" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="truncate font-semibold text-ink" title={file.name}>
                      File: {file.name}
                    </p>
                    <p className="text-muted tabular-nums">
                      {naturalSize ? `${naturalSize.width} × ${naturalSize.height} px · ` : ""}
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
                    onChange={(next) => {
                      setMeta(next);
                      if (next.title.trim()) setTitleError(null);
                    }}
                    folders={folders}
                    folderId={folderId}
                    onFolderChange={setFolderId}
                    disabled={uploading}
                    alwaysOpen
                    titleRequired
                    titleError={titleError}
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
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink">{displayTitleOf(focus)}</p>
                <span className="block truncate text-[11px] text-muted tabular-nums">
                  {focus.width} × {focus.height} px
                </span>
              </div>
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => onDone(null)} className="admin-button-quiet" disabled={uploading || deleting}>
              Batal
            </button>
            {tab === "upload" && !multiple ? (
              <button type="button" onClick={() => void submitUpload()} disabled={uploading || !file} className="admin-button">
                {uploading && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {uploading ? "Mengunggah…" : "Gunakan Gambar"}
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

        {/* Delete confirmation / usage-guard dialog inside MediaPicker */}
        {deleteTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="picker-delete-media-title"
            className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/55 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
            }}
          >
            <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-paper p-5 shadow-xl">
              {deleteInUse ? (
                <>
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
                    <div>
                      <h3 id="picker-delete-media-title" className="font-display text-lg font-semibold text-ink">
                        Foto tidak dapat dihapus
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        Foto <span className="font-semibold text-ink">{displayTitleOf(deleteTarget)}</span> masih digunakan oleh konten berikut:
                      </p>
                    </div>
                  </div>
                  <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                    {activeDeleteUsages.map((u, idx) => (
                      <li key={`${u.kind}-${idx}`} className="rounded bg-warm px-2.5 py-2">
                        <span className="font-semibold text-ink">{u.kind}:</span> {u.label}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted">
                    Lepaskan foto ini dari artikel atau konten tersebut terlebih dahulu sebelum menghapus secara permanen.
                  </p>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setDeleteTarget(null)} className="admin-button-quiet">
                      Mengerti
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h3 id="picker-delete-media-title" className="font-display text-lg font-semibold text-ink">
                    Hapus foto secara permanen?
                  </h3>
                  <p className="text-sm text-muted">
                    Foto <span className="font-semibold text-ink">{displayTitleOf(deleteTarget)}</span>
                    {deleteTarget.originalName && deleteTarget.title ? ` (${deleteTarget.originalName})` : ""} akan dihapus permanen dari database dan disk penyimpanan. Tindakan ini tidak dapat dibatalkan.
                  </p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="admin-button-quiet">
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void confirmDelete()}
                      className="admin-button bg-brand-deep hover:bg-brand"
                    >
                      {deleting ? "Menghapus…" : "Ya, hapus permanen"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
