import { z } from "zod";

import { clampFocal } from "@/lib/media-crop";
import { jsonResponse, requireAdminApi } from "@/server/auth/api";
import { getDb } from "@/server/db";
import {
  cropExistingMediaToFeatured,
  MAX_UPLOAD_BYTES,
  MediaError,
  recentMedia,
  uploadImage,
} from "@/server/media/service";

const cropExistingSchema = z.object({
  action: z.literal("crop-featured"),
  sourceMediaId: z.uuid({ error: "ID gambar sumber tidak valid." }),
  focalX: z.number().min(0).max(100).optional(),
  focalY: z.number().min(0).max(100).optional(),
});

// Image upload for the article editor (featured image, body images, gallery,
// infographic) and the list of recent uploads for the picker.
// Same-origin + valid session only (requireAdminApi); size and type are
// checked from the bytes on the server.

export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const url = new URL(request.url);
  const db = getDb();
  const folderParam = url.searchParams.get("folder");
  const [media, folders] = await Promise.all([
    recentMedia(db, url.searchParams.get("q") ?? "", Number(url.searchParams.get("limit")) || 30, folderParam),
    db.mediaFolder.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return jsonResponse({ media, folders });
}

export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse({ error: "Kiriman JSON tidak valid." }, 400);
    }
    const parsed = cropExistingSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Parameter crop tidak valid." }, 422);
    }
    try {
      const result = await cropExistingMediaToFeatured(
        getDb(),
        parsed.data.sourceMediaId,
        { focalX: parsed.data.focalX, focalY: parsed.data.focalY },
        { adminId: guard.session.admin.id, ip: guard.ip, userAgent: guard.userAgent },
      );
      return jsonResponse(result, result.duplicate ? 200 : 201);
    } catch (error) {
      if (error instanceof MediaError) return jsonResponse({ error: error.message }, 422);
      throw error;
    }
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) return jsonResponse({ error: "Berkas lebih dari 15 MB." }, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ error: "Kiriman tidak valid." }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonResponse({ error: "Pilih berkas gambar." }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return jsonResponse({ error: "Berkas lebih dari 15 MB." }, 413);

  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const rawFolderId = text("folderId").trim();
  const folderId = rawFolderId ? rawFolderId : null;
  if (folderId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(folderId)) {
    return jsonResponse({ error: "Folder media tidak valid." }, 422);
  }
  const title = text("title").trim();
  const requireTitle = text("requireTitle").trim() === "1";
  if (requireTitle && !title) {
    return jsonResponse({ error: "Nama/Judul Foto wajib diisi." }, 422);
  }
  if (title.length > 255) {
    return jsonResponse({ error: "Nama/Judul Foto maksimal 255 karakter." }, 422);
  }
  const preset = text("preset").trim() === "featured" ? "featured" : "default";
  const focalX = clampFocal(text("focalX"));
  const focalY = clampFocal(text("focalY"));
  try {
    const result = await uploadImage(
      getDb(),
      { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) },
      { title: title || undefined, alt: text("alt"), caption: text("caption"), credit: text("credit"), folderId },
      { adminId: guard.session.admin.id, ip: guard.ip, userAgent: guard.userAgent },
      undefined,
      preset === "featured" ? { preset: "featured", focalX, focalY } : {},
    );
    return jsonResponse(result, result.duplicate ? 200 : 201);
  } catch (error) {
    if (error instanceof MediaError) return jsonResponse({ error: error.message }, 422);
    throw error;
  }
}
