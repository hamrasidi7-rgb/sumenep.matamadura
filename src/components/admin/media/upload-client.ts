// Client-side helpers for the shared photo upload flow (Media Library + picker).
// They only talk to the existing endpoint POST /api/admin/media — the server
// still decides what a file is (sharp), strips EXIF, converts to WebP and
// deduplicates. Nothing here changes the API contract.

import { withBasePath } from "@/lib/base-path";
import type { MediaDto } from "@/server/media/service";

export const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/avif,image/gif";
export const ACCEPTED_IMAGE_LABEL = "JPEG, PNG, WebP, AVIF, GIF · maks. 15 MB";
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface UploadMeta {
  alt?: string;
  caption?: string;
  credit?: string;
  folderId?: string | null;
}

export interface UploadResult {
  media: MediaDto;
  duplicate: boolean;
}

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
