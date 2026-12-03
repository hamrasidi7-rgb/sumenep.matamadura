"use client";

import { CircleAlert, CircleCheck, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { MediaDto } from "@/server/media/service";

import { checkImageFile, uploadMediaFile } from "./upload-client";

// Sequential upload queue for one or many photos (drag-and-drop or file
// picker). Files go straight to the Media Library without a metadata form;
// alt/caption/credit can be added later from the photo's detail view.

export interface UploadQueueItem {
  key: string;
  name: string;
  previewUrl: string;
  status: "waiting" | "uploading" | "done" | "error";
  error?: string;
  media?: MediaDto;
  duplicate?: boolean;
}

export interface UploadBatchSummary {
  uploaded: MediaDto[];
  duplicates: number;
  failed: number;
}

export function useUploadQueue(options: {
  folderId?: string | null;
  title?: string;
  onUploaded?: (media: MediaDto, duplicate: boolean) => void;
  onBatchDone?: (summary: UploadBatchSummary) => void;
}) {
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const pending = useRef<{ key: string; file: File; title?: string }[]>([]);
  const running = useRef(false);
  const urls = useRef<string[]>([]);
  const batch = useRef<UploadBatchSummary>({ uploaded: [], duplicates: 0, failed: 0 });
  const opts = useRef(options);
  opts.current = options;

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const patch = useCallback((key: string, next: Partial<UploadQueueItem>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...next } : item)));
  }, []);

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (pending.current.length > 0) {
      const job = pending.current.shift()!;
      patch(job.key, { status: "uploading" });
      try {
        const result = await uploadMediaFile(job.file, {
          ...(job.title ? { title: job.title } : {}),
          folderId: opts.current.folderId ?? null,
        });
        patch(job.key, { status: "done", media: result.media, duplicate: result.duplicate });
        batch.current.uploaded.push(result.media);
        if (result.duplicate) batch.current.duplicates += 1;
        opts.current.onUploaded?.(result.media, result.duplicate);
      } catch (error) {
        batch.current.failed += 1;
        patch(job.key, { status: "error", error: error instanceof Error ? error.message : "Gagal mengunggah." });
      }
    }
    running.current = false;
    const summary = batch.current;
    batch.current = { uploaded: [], duplicates: 0, failed: 0 };
    opts.current.onBatchDone?.(summary);
  }, [patch]);

  const enqueue = useCallback(
    (files: File[]) => {
      const explicitTitle = files.length === 1 ? opts.current.title?.trim() || undefined : undefined;
      const next: UploadQueueItem[] = files.map((file, index) => {
        const key = `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`;
        const problem = checkImageFile(file);
        const previewUrl = URL.createObjectURL(file);
        urls.current.push(previewUrl);
        if (problem) batch.current.failed += 1;
        else pending.current.push({ key, file, title: explicitTitle });
        return { key, name: explicitTitle || file.name, previewUrl, status: problem ? "error" : "waiting", error: problem ?? undefined };
      });
      setItems((current) => [...next, ...current]);
      void pump();
    },
    [pump],
  );

  const clear = useCallback(() => {
    setItems((current) => current.filter((i) => i.status === "waiting" || i.status === "uploading"));
  }, []);

  const busy = items.some((i) => i.status === "waiting" || i.status === "uploading");
  return { items, enqueue, clear, busy };
}

export function UploadQueueList({
  items,
  busy,
  onClear,
}: {
  items: UploadQueueItem[];
  busy: boolean;
  onClear: () => void;
}) {
  if (items.length === 0) return null;
  const done = items.filter((i) => i.status === "done").length;
  return (
    <div className="rounded-xl border border-line bg-paper" aria-live="polite">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <p className="text-xs font-semibold text-ink">
          {busy ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> Mengunggah {done}/{items.length} foto…
            </span>
          ) : (
            `${done} dari ${items.length} foto tersimpan di Media Library`
          )}
        </p>
        {!busy && (
          <button type="button" onClick={onClear} className="admin-icon-button size-7" aria-label="Tutup daftar unggahan">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <ul className="max-h-56 divide-y divide-line overflow-y-auto">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-3 px-3 py-2 text-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.previewUrl} alt="" className="size-9 shrink-0 rounded bg-warm object-cover" />
            <span className="min-w-0 flex-1 truncate text-ink" title={item.name}>
              {item.name}
            </span>
            {item.status === "waiting" && <span className="text-muted">Menunggu</span>}
            {item.status === "uploading" && (
              <span className="inline-flex items-center gap-1 text-muted">
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Mengunggah
              </span>
            )}
            {item.status === "done" && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CircleCheck className="size-3.5" aria-hidden /> {item.duplicate ? "Sudah ada" : "Tersimpan"}
              </span>
            )}
            {item.status === "error" && (
              <span className="inline-flex max-w-[55%] items-center gap-1 text-brand-deep" title={item.error}>
                <CircleAlert className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{item.error}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
