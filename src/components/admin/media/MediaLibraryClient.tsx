"use client";

import { AlertTriangle, Check, Copy, FolderCog, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import {
  createMediaFolderAction,
  deleteMediaAction,
  deleteMediaFolderAction,
  renameMediaFolderAction,
  updateMediaMetaAction,
} from "@/app/(admin)/admin/(panel)/media/actions";
import { formatBytes, formatWib } from "@/components/admin/format";
import { MediaDropzone } from "@/components/admin/media/MediaDropzone";
import { MediaMetaDisclosure, type MediaMetaValue } from "@/components/admin/media/MediaMetaDisclosure";
import { MediaThumbGrid } from "@/components/admin/media/MediaThumbGrid";
import { UploadQueueList, useUploadQueue, type UploadBatchSummary } from "@/components/admin/media/UploadQueue";
import { Notice } from "@/components/admin/Notice";
import { withBasePath } from "@/lib/base-path";
import { FEATURED_IMAGE_LABEL } from "@/lib/media-crop";
import type {
  MediaFolderSummary,
  MediaLibraryData,
  MediaLibraryItem,
  MediaLibraryQuery,
  MediaUsageFilter,
  MediaUsageRef,
} from "@/server/media/library";

// Media Library (/admin/media): visual-first thumbnail gallery.
//   - one primary action "+ Unggah Foto" → drag-and-drop area (one or many
//     photos, no metadata form; drop anywhere on the page works too);
//   - search by file name, compact folder/usage filters;
//   - click a thumbnail → preview + info, optional "Keterangan foto",
//     usage list and delete.
// Uses the same building blocks (grid, dropzone, upload queue, metadata
// fields) as the photo picker in the article editor.

function buildClientHref(query: Partial<MediaLibraryQuery> & { page?: number }) {
  const sp = new URLSearchParams();
  if (query.q?.trim()) sp.set("q", query.q.trim());
  if (query.folder && query.folder !== "semua") sp.set("folder", query.folder);
  if (query.usage && query.usage !== "semua") sp.set("pemakaian", query.usage);
  if (query.page && query.page > 1) sp.set("halaman", String(query.page));
  const qs = sp.toString();
  return qs ? `/admin/media?${qs}` : "/admin/media";
}

const USAGE_FILTERS: readonly { value: MediaUsageFilter; label: string }[] = [
  { value: "semua", label: "Semua pemakaian" },
  { value: "dipakai", label: "Dipakai" },
  { value: "tidak-dipakai", label: "Belum dipakai" },
];

function batchMessage(summary: UploadBatchSummary): { tone: "success" | "error"; message: string } | null {
  const fresh = summary.uploaded.length - summary.duplicates;
  const parts: string[] = [];
  if (fresh > 0) parts.push(fresh === 1 ? "Foto berhasil diunggah ke Media Library." : `${fresh} foto berhasil diunggah ke Media Library.`);
  if (summary.duplicates > 0) parts.push(`${summary.duplicates} foto identik sudah ada di Media Library.`);
  if (summary.failed > 0) parts.push(`${summary.failed} foto gagal diunggah.`);
  if (parts.length === 0) return null;
  return { tone: summary.uploaded.length > 0 ? "success" : "error", message: parts.join(" ") };
}

export function MediaLibraryClient({
  data,
  pagination,
}: {
  data: MediaLibraryData;
  pagination: React.ReactNode;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const currentFolderId =
    data.query.folder !== "semua" && data.query.folder !== "tanpa-folder" ? data.query.folder : "";

  // ── Upload ──────────────────────────────────────────────────────────────
  const [uploadOpen, setUploadOpen] = useState(data.stats.totalCount === 0);
  const [uploadFolderId, setUploadFolderId] = useState(currentFolderId);
  const [uploadTitle, setUploadTitle] = useState("");
  const queue = useUploadQueue({
    folderId: uploadFolderId || null,
    title: uploadTitle,
    onBatchDone: (summary) => {
      const msg = batchMessage(summary);
      if (msg) setNotice(msg);
      if (summary.uploaded.length > 0) {
        setUploadTitle("");
        router.refresh();
      }
    },
  });

  useEffect(() => setUploadFolderId(currentFolderId), [currentFolderId]);

  // ── Detail ──────────────────────────────────────────────────────────────
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail: MediaLibraryItem | null = data.items.find((item) => item.id === detailId) ?? null;
  const [editMeta, setEditMeta] = useState<MediaMetaValue>({ title: "", alt: "", caption: "", credit: "" });
  const [editFolderId, setEditFolderId] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setEditMeta({
      title: detail?.title ?? "",
      alt: detail?.alt ?? "",
      caption: detail?.caption ?? "",
      credit: detail?.credit ?? "",
    });
    setEditFolderId(detail?.folderId ?? "");
    setCopied(false);
  }, [detail]);

  useEffect(() => {
    if (!detailId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailId(null);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const target = e.target as HTMLElement | null;
        if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
        const index = data.items.findIndex((i) => i.id === detailId);
        const next = data.items[index + (e.key === "ArrowRight" ? 1 : -1)];
        if (next) setDetailId(next.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailId, data.items]);

  // ── Folders / delete ───────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<MediaLibraryItem | null>(null);
  const [deleteBlockedUsages, setDeleteBlockedUsages] = useState<MediaUsageRef[]>([]);
  const [folderPanelOpen, setFolderPanelOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<MediaFolderSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");

  async function handleCopyUrl(item: MediaLibraryItem) {
    try {
      await navigator.clipboard.writeText(item.src);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice({ tone: "error", message: "Gagal menyalin tautan gambar." });
    }
  }

  function handleSaveMeta() {
    if (!detail) return;
    setNotice(null);
    startTransition(async () => {
      const res = await updateMediaMetaAction(detail.id, {
        title: editMeta.title,
        alt: editMeta.alt,
        caption: editMeta.caption,
        credit: editMeta.credit,
        folderId: editFolderId ? editFolderId : null,
      });
      if (!res.ok) {
        setNotice({ tone: "error", message: res.error });
        return;
      }
      setNotice({ tone: "success", message: "Metadata dan folder gambar diperbarui." });
      router.refresh();
    });
  }

  function openDeleteTarget(item: MediaLibraryItem) {
    setDeleteBlockedUsages(item.usages);
    setDeleteTarget(item);
  }

  function confirmDeleteMedia() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setNotice(null);
    startTransition(async () => {
      const res = await deleteMediaAction(target.id);
      if (!res.ok) {
        if (res.usages && res.usages.length > 0) {
          setDeleteBlockedUsages(res.usages);
        } else {
          setDeleteTarget(null);
        }
        setNotice({ tone: "error", message: res.error });
        return;
      }
      setDeleteTarget(null);
      setDeleteBlockedUsages([]);
      setDetailId((prev) => (prev === target.id ? null : prev));
      setNotice({ tone: "success", message: `Gambar "${target.title || target.originalName}" dihapus permanen.` });
      router.refresh();
    });
  }

  function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) {
      setNotice({ tone: "error", message: "Masukkan nama folder baru." });
      return;
    }
    setNotice(null);
    startTransition(async () => {
      const res = await createMediaFolderAction(newFolderName.trim());
      if (!res.ok) {
        setNotice({ tone: "error", message: res.error });
        return;
      }
      setNewFolderName("");
      setNotice({ tone: "success", message: `Folder "${res.folder.name}" dibuat.` });
      router.refresh();
    });
  }

  function handleRenameFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFolder) return;
    setNotice(null);
    startTransition(async () => {
      const res = await renameMediaFolderAction(editingFolder.id, renameValue.trim());
      if (!res.ok) {
        setNotice({ tone: "error", message: res.error });
        return;
      }
      setEditingFolder(null);
      setRenameValue("");
      setNotice({ tone: "success", message: `Nama folder diubah menjadi "${res.folder.name}".` });
      router.refresh();
    });
  }

  function handleDeleteFolder(folder: MediaFolderSummary) {
    setNotice(null);
    startTransition(async () => {
      const res = await deleteMediaFolderAction(folder.id);
      if (!res.ok) {
        setNotice({ tone: "error", message: res.error });
        return;
      }
      setNotice({
        tone: "success",
        message: `Folder "${res.name}" dihapus (${res.movedCount} gambar dipindahkan ke Tanpa folder).`,
      });
      if (data.query.folder === folder.id) {
        router.push(buildClientHref({ ...data.query, folder: "semua", page: 1 }));
      } else {
        router.refresh();
      }
    });
  }

  const filtered = Boolean(data.query.q || data.query.folder !== "semua" || data.query.usage !== "semua");

  return (
    <div
      className="space-y-5"
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes("Files")) setUploadOpen(true);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        queue.enqueue(Array.from(e.dataTransfer.files));
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold md:text-[2rem]">Media Library</h1>
          <p className="mt-1 text-sm text-muted tabular-nums">
            {data.stats.totalCount.toLocaleString("id-ID")} foto · {formatBytes(data.stats.totalBytes)} ·{" "}
            {data.stats.usedCount} dipakai · {data.stats.unusedCount} belum dipakai
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUploadOpen((v) => !v)}
          aria-expanded={uploadOpen}
          className="admin-button"
        >
          <Plus className="size-4" aria-hidden />
          Unggah Foto
        </button>
      </div>

      {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}

      {/* Upload area */}
      {uploadOpen && (
        <section aria-label="Unggah foto" className="space-y-3">
          <div className="relative">
            <MediaDropzone
              multiple
              onFiles={queue.enqueue}
              hint={`Foto disimpan utuh (WebP, maks. 2400 px, EXIF/lokasi dihapus). Crop ${FEATURED_IMAGE_LABEL} dilakukan saat dipakai sebagai gambar utama.`}
            />
            {data.stats.totalCount > 0 && (
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="admin-icon-button absolute top-2 right-2 size-8"
                aria-label="Tutup area unggah"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted sm:max-w-md">
              <span className="shrink-0 font-semibold text-ink">Judul foto</span>
              <input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                maxLength={255}
                placeholder="Nama/Judul Foto untuk unggahan tunggal (opsional)"
                className="admin-input min-h-8 flex-1 py-0 text-xs"
              />
            </label>
            {data.folders.length > 0 && (
              <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
                Simpan ke folder
                <select
                  value={uploadFolderId}
                  onChange={(e) => setUploadFolderId(e.target.value)}
                  className="admin-input min-h-8 w-auto py-0 text-xs"
                  aria-label="Folder tujuan unggahan"
                >
                  <option value="">Tanpa folder</option>
                  {data.folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <UploadQueueList items={queue.items} busy={queue.busy} onClear={queue.clear} />
        </section>
      )}

      {/* Toolbar: search + compact filters */}
      <div className="flex flex-col gap-2 border-b border-line pb-4 md:flex-row md:items-center">
        <form method="get" action={withBasePath("/admin/media")} className="flex min-w-0 flex-1 items-center gap-2">
          {data.query.folder !== "semua" && <input type="hidden" name="folder" value={data.query.folder} />}
          {data.query.usage !== "semua" && <input type="hidden" name="pemakaian" value={data.query.usage} />}
          <label className="relative min-w-0 flex-1 md:max-w-sm">
            <span className="sr-only">Cari foto</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              name="q"
              defaultValue={data.query.q}
              placeholder="Cari judul foto atau nama file…"
              className="admin-input min-h-10 w-full pl-9 text-sm"
            />
          </label>
          <button type="submit" className="admin-button-quiet min-h-10 shrink-0 px-3">
            Cari
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter folder"
            value={data.query.folder}
            onChange={(e) => router.push(buildClientHref({ ...data.query, folder: e.target.value, page: 1 }))}
            className="admin-input min-h-10 w-auto text-sm"
          >
            <option value="semua">Semua folder ({data.stats.totalCount})</option>
            <option value="tanpa-folder">Tanpa folder ({data.stats.withoutFolderCount})</option>
            {data.folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name} ({folder.mediaCount})
              </option>
            ))}
          </select>
          <select
            aria-label="Filter pemakaian"
            value={data.query.usage}
            onChange={(e) =>
              router.push(buildClientHref({ ...data.query, usage: e.target.value as MediaUsageFilter, page: 1 }))
            }
            className="admin-input min-h-10 w-auto text-sm"
          >
            {USAGE_FILTERS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setFolderPanelOpen((v) => !v)}
            aria-expanded={folderPanelOpen}
            className="admin-button-quiet min-h-10 px-3"
          >
            <FolderCog className="size-4" aria-hidden />
            Kelola folder
          </button>
        </div>
      </div>

      {/* Folder management (collapsed by default) */}
      {folderPanelOpen && (
        <div className="space-y-3 rounded-xl border border-line bg-paper p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold">Kelola folder media</h2>
            <button
              type="button"
              onClick={() => setFolderPanelOpen(false)}
              className="admin-icon-button"
              aria-label="Tutup kelola folder"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <form onSubmit={handleCreateFolder} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="new-folder-name">
              Nama folder baru
            </label>
            <input
              id="new-folder-name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              maxLength={100}
              placeholder="Nama folder baru (mis. Liputan Kepulauan)"
              className="admin-input min-h-10 min-w-0 flex-1 text-sm sm:max-w-xs"
            />
            <button type="submit" disabled={pending} className="admin-button-quiet min-h-10">
              Tambah folder
            </button>
          </form>
          {data.folders.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {data.folders.map((folder) => {
                const isEditing = editingFolder?.id === folder.id;
                return (
                  <li key={folder.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    {isEditing ? (
                      <form onSubmit={handleRenameFolder} className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          maxLength={100}
                          aria-label="Nama folder baru"
                          className="admin-input h-8 min-h-8 min-w-0 flex-1 text-sm"
                          required
                        />
                        <button type="submit" disabled={pending} className="admin-button h-8 min-h-8 px-3 text-xs">
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolder(null)}
                          className="admin-button-quiet h-8 min-h-8 px-2.5 text-xs"
                        >
                          Batal
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <span className="font-semibold text-ink">{folder.name}</span>{" "}
                          <span className="text-xs text-muted">({folder.mediaCount} gambar)</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolder(folder);
                              setRenameValue(folder.name);
                            }}
                            className="admin-button-quiet h-8 min-h-8 px-2.5 text-xs"
                          >
                            <Pencil className="size-3.5" aria-hidden /> Ubah nama
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleDeleteFolder(folder)}
                            className="admin-button-quiet h-8 min-h-8 px-2.5 text-xs text-brand-deep hover:border-brand/40"
                          >
                            <Trash2 className="size-3.5" aria-hidden /> Hapus
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-muted">
            Menghapus folder tidak menghapus berkas gambar; gambar di dalamnya berpindah ke Tanpa folder.
          </p>
        </div>
      )}

      {/* Gallery */}
      {data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-paper p-10 text-center">
          <p className="font-semibold text-ink">{filtered ? "Tidak ada foto yang cocok." : "Belum ada foto."}</p>
          <p className="mt-1 text-sm text-muted">
            {filtered ? "Ubah kata kunci atau filter, atau unggah foto baru." : "Seret foto ke halaman ini atau klik Unggah Foto."}
          </p>
          {filtered && (
            <Link href="/admin/media" className="admin-button-quiet mt-4 inline-flex">
              Reset filter
            </Link>
          )}
        </div>
      ) : (
        <MediaThumbGrid
          items={data.items.map((item) => ({
            ...item,
            title: item.title || item.originalName,
            subtitle: item.title ? item.originalName : undefined,
            badge:
              item.totalUsages > 0 ? (
                <span className="rounded bg-ink/70 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  Dipakai
                </span>
              ) : undefined,
          }))}
          selectedIds={detailId ? [detailId] : []}
          onSelect={setDetailId}
          onDelete={(id) => {
            const target = data.items.find((item) => item.id === id);
            if (target) openDeleteTarget(target);
          }}
        />
      )}

      {pagination}

      {/* Detail modal: preview + info + optional metadata */}
      {detail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detail foto"
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetailId(null);
          }}
        >
          <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-paper shadow-2xl sm:rounded-2xl md:flex-row">
            <div className="flex min-h-[14rem] flex-1 items-center justify-center bg-ink/95 p-3 md:p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detail.src}
                alt={detail.alt || detail.originalName}
                className="max-h-[40dvh] w-auto max-w-full object-contain md:max-h-[80dvh]"
              />
            </div>
            <aside className="flex w-full min-w-0 flex-col overflow-y-auto md:w-[22rem] md:shrink-0">
              <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink" title={detail.title || detail.originalName}>
                    {detail.title || detail.originalName}
                  </p>
                  <p className="truncate text-xs text-muted" title={detail.originalName}>
                    File asli: {detail.originalName}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    {detail.width} × {detail.height} px · {formatBytes(detail.sizeBytes)}
                  </p>
                </div>
                <button type="button" onClick={() => setDetailId(null)} className="admin-icon-button size-8 shrink-0" aria-label="Tutup detail">
                  <X className="size-4" aria-hidden />
                </button>
              </div>

              <div className="space-y-4 p-4">
                <dl className="space-y-1 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Diunggah</dt>
                    <dd className="text-right text-ink">{formatWib(new Date(detail.createdAtIso))}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Folder</dt>
                    <dd className="text-right text-ink">{detail.folderName ?? "Tanpa folder"}</dd>
                  </div>
                </dl>

                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded bg-warm px-2 py-1.5 text-[11px] text-ink">{detail.src}</code>
                  <button type="button" onClick={() => void handleCopyUrl(detail)} className="admin-button-quiet min-h-8 shrink-0 px-2 text-xs">
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-emerald-700" aria-hidden /> Disalin
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden /> Salin URL
                      </>
                    )}
                  </button>
                </div>

                <MediaMetaDisclosure
                  value={editMeta}
                  onChange={setEditMeta}
                  folders={data.folders}
                  folderId={editFolderId}
                  onFolderChange={setEditFolderId}
                  disabled={pending}
                  defaultOpen
                  footer={
                    <button type="button" onClick={handleSaveMeta} disabled={pending} className="admin-button min-h-10 w-full">
                      Simpan metadata
                    </button>
                  }
                />

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted">Dipakai di ({detail.totalUsages})</p>
                  {detail.totalUsages === 0 ? (
                    <p className="text-xs text-muted">Belum digunakan oleh artikel, penulis, atau pengaturan situs.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {detail.usages.map((u, idx) => (
                        <li key={`${u.kind}-${idx}`} className="rounded bg-warm px-2.5 py-1.5">
                          <span className="font-semibold text-ink">{u.kind}:</span>{" "}
                          {u.href ? (
                            <Link href={u.href} className="text-brand underline hover:text-brand-deep">
                              {u.label}
                            </Link>
                          ) : (
                            <span>{u.label}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  disabled={pending}
                  onClick={() => openDeleteTarget(detail)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-deep hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  {detail.totalUsages > 0 ? "Hapus foto (sedang dipakai)" : "Hapus permanen"}
                </button>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Delete confirmation / usage-guard dialog */}
      {deleteTarget && (() => {
        const activeUsages = deleteBlockedUsages.length > 0 ? deleteBlockedUsages : deleteTarget.usages;
        const inUse = deleteTarget.totalUsages > 0 || activeUsages.length > 0;
        const displayName = deleteTarget.title || deleteTarget.originalName;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hapus-media-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !pending) setDeleteTarget(null);
            }}
          >
            <div className="w-full max-w-md space-y-4 rounded-xl border border-line bg-paper p-5 shadow-xl">
              {inUse ? (
                <>
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
                    <div>
                      <h2 id="hapus-media-title" className="font-display text-lg font-semibold text-ink">
                        Foto tidak dapat dihapus
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        Foto <span className="font-semibold text-ink">{displayName}</span> masih digunakan oleh konten berikut:
                      </p>
                    </div>
                  </div>
                  <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                    {activeUsages.map((u, idx) => (
                      <li key={`${u.kind}-${idx}`} className="rounded bg-warm px-2.5 py-2">
                        <span className="font-semibold text-ink">{u.kind}:</span>{" "}
                        {u.href ? (
                          <Link href={u.href} className="text-brand underline hover:text-brand-deep">
                            {u.label}
                          </Link>
                        ) : (
                          <span>{u.label}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted">
                    Lepaskan foto dari artikel atau konten di atas terlebih dahulu sebelum menghapus permanen.
                  </p>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setDeleteTarget(null)} className="admin-button-quiet">
                      Mengerti
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 id="hapus-media-title" className="font-display text-lg font-semibold text-ink">
                    Hapus gambar secara permanen?
                  </h2>
                  <p className="text-sm text-muted">
                    Gambar <span className="font-semibold text-ink">{displayName}</span>
                    {deleteTarget.title ? ` (${deleteTarget.originalName})` : ""} ({formatBytes(deleteTarget.sizeBytes)}) akan dihapus permanen dari database dan disk penyimpanan. Tindakan ini tidak bisa dibatalkan.
                  </p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" disabled={pending} onClick={() => setDeleteTarget(null)} className="admin-button-quiet">
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={confirmDeleteMedia}
                      className="admin-button bg-brand-deep hover:bg-brand"
                    >
                      {pending ? "Menghapus…" : "Ya, hapus permanen"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
