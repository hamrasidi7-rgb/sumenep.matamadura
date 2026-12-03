// Client-side helpers for the shared photo upload, metadata edit, and delete flow
// (Media Library + picker). Talks to /api/admin/media and /api/admin/media/[id].

import { withBasePath } from "@/lib/base-path";
import type { MediaDto, MediaUsageRef } from "@/server/media/service";

export const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/avif,image/gif";
export const ACCEPTED_IMAGE_LABEL = "JPEG, PNG, WebP, AVIF, GIF · maks. 15 MB";
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface UploadMeta {
  title?: string;
  requireTitle?: boolean;
  alt?: string;
  caption?: string;
  credit?: string;
  folderId?: string | null;
}

export interface UploadResult {
  media: MediaDto;
  duplicate: boolean;
}

export type DeleteMediaClientResult =
  | { ok: true }
  | { ok: false; status: number; error: string; usages: MediaUsageRef[] };

/** Quick check before sending; the server re-validates from the bytes. */
export function checkImageFile(file: File): string | null {
  if (file.type && !file.type.startsWith("image/")) return `${file.name}: bukan berkas gambar.`;
  if (file.size === 0) return `${file.name}: berkas kosong.`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: lebih dari 15 MB.`;
  return null;
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Uploads one original photo (no crop) to the Media Library. Throws Error(message) on failure. */
export async function uploadMediaFile(file: File, meta: UploadMeta = {}): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", (meta.title ?? "").trim());
  if (meta.requireTitle) form.append("requireTitle", "1");
  form.append("alt", (meta.alt ?? "").trim());
  form.append("caption", (meta.caption ?? "").trim());
  form.append("credit", (meta.credit ?? "").trim());
  if (meta.folderId) form.append("folderId", meta.folderId);
  let res: Response;
  try {
    res = await fetch(withBasePath("/api/admin/media"), { method: "POST", body: form });
  } catch {
    throw new Error("Gagal mengunggah. Periksa koneksi lalu coba lagi.");
  }
  const body = await readJson(res);
  if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Gagal mengunggah foto.");
  return { media: body.media as MediaDto, duplicate: Boolean(body.duplicate) };
}

/**
 * Creates a 1200 × 750 (16:10) copy of an existing Media Library photo around
 * the focal point. The original stays untouched in the library.
 */
export async function cropMediaToFeatured(
  sourceMediaId: string,
  focal: { focalX: number; focalY: number },
): Promise<UploadResult> {
  let res: Response;
  try {
    res = await fetch(withBasePath("/api/admin/media"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "crop-featured", sourceMediaId, focalX: focal.focalX, focalY: focal.focalY }),
    });
  } catch {
    throw new Error("Gagal menghubungi server saat memproses crop.");
  }
  const body = await readJson(res);
  if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Gagal menerapkan crop 1200 × 750.");
  return { media: body.media as MediaDto, duplicate: Boolean(body.duplicate) };
}

/** Updates metadata (title, alt, caption, credit, folder) without modifying the stored image file. */
export async function updateMediaMetadata(
  mediaId: string,
  meta: { title?: string; alt: string; caption: string; credit: string; folderId?: string | null },
): Promise<MediaDto> {
  let res: Response;
  try {
    res = await fetch(withBasePath(`/api/admin/media/${encodeURIComponent(mediaId)}`), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(meta),
    });
  } catch {
    throw new Error("Gagal menghubungi server saat menyimpan metadata.");
  }
  const body = await readJson(res);
  if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Gagal menyimpan metadata gambar.");
  return body.media as MediaDto;
}

/** Deletes a media item via DELETE /api/admin/media/[id]; returns 409 usages if still referenced. */
export async function deleteMediaFile(mediaId: string): Promise<DeleteMediaClientResult> {
  let res: Response;
  try {
    res = await fetch(withBasePath(`/api/admin/media/${encodeURIComponent(mediaId)}`), {
      method: "DELETE",
    });
  } catch {
    return { ok: false, status: 0, error: "Gagal menghubungi server saat menghapus foto.", usages: [] };
  }
  const body = await readJson(res);
  if (res.ok) return { ok: true };
  return {
    ok: false,
    status: res.status,
    error: typeof body.error === "string" ? body.error : "Gagal menghapus foto.",
    usages: Array.isArray(body.usages) ? (body.usages as MediaUsageRef[]) : [],
  };
}
