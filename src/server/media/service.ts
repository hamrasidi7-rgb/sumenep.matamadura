import { createHash } from "node:crypto";

import { Prisma, type Media, type PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { z } from "zod";

import type { MediaAsset } from "@/content/types";
import {
  clampFocal,
  computeCoverCrop,
  FEATURED_IMAGE_HEIGHT,
  FEATURED_IMAGE_WIDTH,
  type MediaUploadPreset,
} from "@/lib/media-crop";
import { logActivity } from "@/server/activity-log";

import { buildMediaUrl, getMediaStorage } from "./storage";

// Image upload for the CMS (Fase 4 minimum: upload + recent list; delete was
// added with the move to disk storage — API only, the Media Library UI with
// folders, search and delete buttons is Fase 6).
//
// Adapted from Busacare's upload route + sharp pipeline: decode with sharp
// (the bytes, not the file name or the browser's MIME type, decide what the
// file is), auto-rotate, strip all metadata (EXIF/GPS), cap the size, store
// WebP. Duplicates (same original bytes) return the existing media row.

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_INPUT_PIXELS = 50_000_000;
const MAX_EDGE = 2400;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "heif", "gif"]);

export class MediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaError";
  }
}

export const mediaMetaSchema = z.object({
  title: z.string().trim().max(255).optional(),
  alt: z.string().trim().max(500).default(""),
  caption: z.string().trim().max(500).default(""),
  credit: z.string().trim().max(200).default(""),
  folderId: z.uuid().nullable().optional(),
});
export type MediaMeta = z.input<typeof mediaMetaSchema>;

export const mediaUrl = (key: string) => buildMediaUrl(key);

export interface MediaUsageRef {
  kind: "Gambar utama" | "Gambar OG" | "Isi/Galeri" | "Avatar penulis" | "OG situs";
  label: string;
  href?: string;
}

export interface MediaDto {
  id: string;
  src: string;
  width: number;
  height: number;
  title?: string;
  originalName?: string;
  alt: string;
  caption: string;
  credit: string;
  folderId: string | null;
  usages?: MediaUsageRef[];
  totalUsages?: number;
}

export function mediaDisplayTitle(media: {
  title?: string | null;
  originalName?: string | null;
  alt?: string | null;
}): string {
  return media.title?.trim() || media.originalName?.trim() || media.alt?.trim() || "Tanpa judul";
}

export const mediaUsageInclude = {
  heroOf: { select: { id: true, title: true }, take: 10 },
  ogOf: { select: { id: true, title: true }, take: 10 },
  usages: { select: { article: { select: { id: true, title: true } } }, take: 10 },
  authorAvatars: { select: { id: true, name: true }, take: 10 },
  siteDefaultOg: { select: { id: true }, take: 1 },
  _count: { select: { heroOf: true, ogOf: true, usages: true, authorAvatars: true, siteDefaultOg: true } },
} satisfies Prisma.MediaInclude;

export type MediaUsageInput = {
  heroOf: { id: string; title: string }[];
  ogOf: { id: string; title: string }[];
  usages: { article: { id: string; title: string } }[];
  authorAvatars: { id: string; name: string }[];
  siteDefaultOg: { id: number }[];
  _count: {
    heroOf: number;
    ogOf: number;
    usages: number;
    authorAvatars: number;
    siteDefaultOg: number;
  };
};

export function summarizeMediaUsage(row: MediaUsageInput): { usages: MediaUsageRef[]; totalUsages: number } {
  const refs: MediaUsageRef[] = [];
  const seen = new Set<string>();
  const pushUnique = (ref: MediaUsageRef, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    refs.push(ref);
  };

  for (const a of row.heroOf) {
    pushUnique({ kind: "Gambar utama", label: a.title, href: `/admin/artikel/${a.id}` }, `hero:${a.id}`);
  }
  for (const a of row.ogOf) {
    pushUnique({ kind: "Gambar OG", label: a.title, href: `/admin/artikel/${a.id}` }, `og:${a.id}`);
  }
  for (const u of row.usages) {
    pushUnique({ kind: "Isi/Galeri", label: u.article.title, href: `/admin/artikel/${u.article.id}` }, `body:${u.article.id}`);
  }
  for (const author of row.authorAvatars) {
    pushUnique({ kind: "Avatar penulis", label: author.name, href: "/admin/penulis" }, `author:${author.id}`);
  }
  if (row.siteDefaultOg.length > 0) {
    pushUnique({ kind: "OG situs", label: "Gambar share bawaan portal", href: "/admin/pengaturan" }, "site:og");
  }

  const totalUsages =
    row._count.heroOf +
    row._count.ogOf +
    row._count.usages +
    row._count.authorAvatars +
    row._count.siteDefaultOg;

  return { usages: refs, totalUsages };
}

export function formatMediaInUseError(usages: readonly MediaUsageRef[], totalUsages: number): string {
  if (usages.length === 0) {
    return "Gambar masih dipakai (artikel, penulis, atau pengaturan situs). Lepaskan dulu sebelum menghapus.";
  }
  const preview = usages
    .slice(0, 3)
    .map((u) => `${u.kind}: "${u.label}"`)
    .join(", ");
  const more = totalUsages > 3 ? ` dan ${totalUsages - 3} referensi lainnya` : "";
  return `Foto tidak dapat dihapus karena masih digunakan pada ${preview}${more}. Lepaskan foto dari konten tersebut terlebih dahulu.`;
}

export interface ProcessImageOptions {
  preset?: MediaUploadPreset;
  focalX?: number;
  focalY?: number;
}

export function toMediaDto(
  media: Pick<Media, "id" | "storageKey" | "width" | "height" | "alt" | "caption" | "credit"> & {
    title?: string | null;
    originalName?: string;
    folderId?: string | null;
  },
): MediaDto {
  return {
    id: media.id,
    src: mediaUrl(media.storageKey),
    width: media.width ?? FEATURED_IMAGE_WIDTH,
    height: media.height ?? FEATURED_IMAGE_HEIGHT,
    title: media.title ?? "",
    originalName: media.originalName ?? "",
    alt: media.alt,
    caption: media.caption ?? "",
    credit: media.credit ?? "",
    folderId: media.folderId ?? null,
  };
}

/** Media row → the frontend's MediaAsset. Per-use alt/caption/credit win over the media defaults. */
export function toMediaAsset(media: MediaDto, override: { alt?: string; caption?: string; credit?: string } = {}): MediaAsset {
  const caption = override.caption?.trim() || media.caption.trim();
  const credit = override.credit?.trim() || media.credit.trim();
  return {
    src: media.src,
    width: media.width,
    height: media.height,
    alt: override.alt?.trim() || media.alt || media.title || "",
    ...(caption ? { caption } : {}),
    ...(credit ? { credit } : {}),
    fullSrc: media.src,
  };
}

/** Decodes, checks and converts an uploaded image. Throws MediaError for anything unacceptable. */
export async function processImage(
  bytes: Buffer,
  options: ProcessImageOptions = {},
): Promise<{ data: Buffer; width: number; height: number }> {
  if (bytes.length === 0) throw new MediaError("Berkas kosong.");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new MediaError("Berkas lebih dari 15 MB.");
  let format: string | undefined;
  try {
    format = (await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format;
  } catch {
    throw new MediaError("Berkas bukan gambar yang bisa dibaca.");
  }
  if (!format || !ACCEPTED_FORMATS.has(format)) {
    throw new MediaError("Format tidak didukung. Gunakan JPEG, PNG, WebP, AVIF, atau GIF.");
  }

  if (options.preset === "featured") {
    const focalX = clampFocal(options.focalX);
    const focalY = clampFocal(options.focalY);
    const { data: rawPixels, info: rawInfo } = await sharp(bytes, {
      limitInputPixels: MAX_INPUT_PIXELS,
      animated: false,
    })
      .rotate()
      .toColorspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });

    const crop = computeCoverCrop(
      rawInfo.width,
      rawInfo.height,
      FEATURED_IMAGE_WIDTH,
      FEATURED_IMAGE_HEIGHT,
      focalX,
      focalY,
    );

    const { data, info } = await sharp(rawPixels, {
      raw: { width: rawInfo.width, height: rawInfo.height, channels: rawInfo.channels },
    })
      .extract(crop)
      .resize(FEATURED_IMAGE_WIDTH, FEATURED_IMAGE_HEIGHT, { fit: "fill" })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });

    return { data, width: info.width, height: info.height };
  }

  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function assertFolderExists(db: PrismaClient | Prisma.TransactionClient, folderId: string | null | undefined) {
  if (!folderId) return;
  const folder = await db.mediaFolder.findUnique({ where: { id: folderId }, select: { id: true } });
  if (!folder) throw new MediaError("Folder media tidak ditemukan.");
}

export async function uploadImage(
  db: PrismaClient,
  file: { name: string; bytes: Buffer },
  meta: MediaMeta,
  actor: { adminId: number; ip?: string | null; userAgent?: string | null },
  now = new Date(),
  options: ProcessImageOptions = {},
): Promise<{ media: MediaDto; duplicate: boolean }> {
  const fields = mediaMetaSchema.parse(meta);
  const featured = options.preset === "featured";
  const focalX = clampFocal(options.focalX);
  const focalY = clampFocal(options.focalY);

  const hasher = createHash("sha256").update(file.bytes);
  if (featured) hasher.update(`|featured:${FEATURED_IMAGE_WIDTH}x${FEATURED_IMAGE_HEIGHT}:${focalX}:${focalY}`);
  const sha256 = hasher.digest("hex");

  const existing = await db.media.findUnique({ where: { sha256 } });
  if (existing) return { media: toMediaDto(existing), duplicate: true };

  await assertFolderExists(db, fields.folderId);
  const processed = await processImage(file.bytes, featured ? { preset: "featured", focalX, focalY } : {});
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const key = `${now.getUTCFullYear()}/${month}/${sha256.slice(0, 16)}.webp`;
  await getMediaStorage().put(key, processed.data, "image/webp");

  let media: Media;
  try {
    media = await db.$transaction(async (tx) => {
      const created = await tx.media.create({
        data: {
          storageKey: key,
          originalName: safeOriginalName(file.name),
          title: fields.title ? fields.title : null,
          mimeType: "image/webp",
          sizeBytes: processed.data.length,
          width: processed.width,
          height: processed.height,
          sha256,
          alt: fields.alt,
          caption: fields.caption || null,
          credit: fields.credit || null,
          folderId: fields.folderId ?? null,
        },
      });
      await logActivity(tx, {
        actor: "ADMIN",
        adminId: actor.adminId,
        action: "media.upload",
        entityType: "media",
        entityId: created.id,
        summary: `Gambar diunggah: ${created.title || created.originalName}`,
        meta: {
          width: processed.width,
          height: processed.height,
          bytes: processed.data.length,
          ...(created.title ? { title: created.title } : {}),
          ...(featured ? { preset: "featured", focalX, focalY } : {}),
          ...(fields.folderId ? { folderId: fields.folderId } : {}),
        },
        ip: actor.ip,
        userAgent: actor.userAgent,
      });
      return created;
    });
  } catch (error) {
    // Hapus objek orphan di storage bila DB gagal menyimpan, kecuali sudah ada baris sha256 yang sama.
    const existingAfter = await db.media.findUnique({ where: { sha256 } }).catch(() => null);
    if (!existingAfter) await getMediaStorage().remove(key).catch(() => {});
    throw error;
  }
  return { media: toMediaDto(media), duplicate: false };
}

/**
 * Generates a 1200 × 750 (16:10) featured-image crop from an existing Media Library item
 * anchored on `(focalX%, focalY%)` without mutating the original asset shared by other articles.
 */
export async function cropExistingMediaToFeatured(
  db: PrismaClient,
  sourceMediaId: string,
  focal: { focalX?: number; focalY?: number },
  actor: { adminId: number; ip?: string | null; userAgent?: string | null },
  now = new Date(),
): Promise<{ media: MediaDto; duplicate: boolean }> {
  const source = await db.media.findUnique({ where: { id: sourceMediaId } });
  if (!source) throw new MediaError("Gambar sumber tidak ditemukan.");
  const bytes = await getMediaStorage().get(source.storageKey);
  if (!bytes) throw new MediaError("Berkas gambar sumber tidak tersedia di penyimpanan.");

  return uploadImage(
    db,
    { name: source.originalName, bytes },
    {
      title: source.title ?? "",
      alt: source.alt,
      caption: source.caption ?? "",
      credit: source.credit ?? "",
      folderId: source.folderId,
    },
    actor,
    now,
    {
      preset: "featured",
      focalX: clampFocal(focal.focalX),
      focalY: clampFocal(focal.focalY),
    },
  );
}

export async function updateMediaMeta(
  db: PrismaClient,
  id: string,
  meta: MediaMeta,
  actor: { adminId: number; ip?: string | null; userAgent?: string | null },
): Promise<MediaDto> {
  const fields = mediaMetaSchema.parse(meta);
  if (fields.folderId) await assertFolderExists(db, fields.folderId);
  return db.$transaction(async (tx) => {
    const media = await tx.media.update({
      where: { id },
      data: {
        ...(fields.title !== undefined ? { title: fields.title || null } : {}),
        alt: fields.alt,
        caption: fields.caption || null,
        credit: fields.credit || null,
        ...(fields.folderId !== undefined ? { folderId: fields.folderId } : {}),
      },
    });
    await logActivity(tx, {
      actor: "ADMIN",
      adminId: actor.adminId,
      action: "media.update",
      entityType: "media",
      entityId: id,
      summary: `Keterangan gambar diubah: ${media.title || media.originalName}`,
      meta: {
        ...(fields.title !== undefined ? { title: fields.title || null } : {}),
        ...(fields.folderId !== undefined ? { folderId: fields.folderId } : {}),
      },
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
    return toMediaDto(media);
  });
}

export type DeleteMediaResult =
  | { ok: true; storageKey: string }
  | { ok: false; status: 404 | 409; error: string; usages?: MediaUsageRef[] };

/**
 * Deletes an image safely:
 * 1. Explicitly inspects all 5 content references (featured image, OG image,
 *    article body/gallery, author avatar, site default OG) and refuses with
 *    409 + detailed usage list if still in use.
 * 2. Database foreign keys (ON DELETE RESTRICT) also enforce referential
 *    integrity against concurrent writes.
 * 3. Physical storage file is only removed after verifying no other DB row
 *    references the same storageKey.
 */
export async function deleteMedia(
  db: PrismaClient,
  id: string,
  actor: { adminId: number; ip?: string | null; userAgent?: string | null },
): Promise<DeleteMediaResult> {
  type TxOutcome =
    | { kind: "not-found" }
    | { kind: "in-use"; usages: MediaUsageRef[]; totalUsages: number }
    | { kind: "deleted"; media: Media };

  let outcome: TxOutcome;
  try {
    outcome = await db.$transaction(async (tx): Promise<TxOutcome> => {
      const row = await tx.media.findUnique({ where: { id }, include: mediaUsageInclude });
      if (!row) return { kind: "not-found" };

      const { usages, totalUsages } = summarizeMediaUsage(row);
      if (totalUsages > 0) {
        return { kind: "in-use", usages, totalUsages };
      }

      await tx.media.delete({ where: { id } });
      await logActivity(tx, {
        actor: "ADMIN",
        adminId: actor.adminId,
        action: "media.delete",
        entityType: "media",
        entityId: id,
        summary: `Gambar dihapus: ${row.title || row.originalName}`,
        meta: { storageKey: row.storageKey, sha256: row.sha256, originalName: row.originalName },
        ip: actor.ip,
        userAgent: actor.userAgent,
      });
      return { kind: "deleted", media: row };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      const row = await db.media.findUnique({ where: { id }, include: mediaUsageInclude }).catch(() => null);
      const summary = row ? summarizeMediaUsage(row) : { usages: [], totalUsages: 0 };
      return {
        ok: false,
        status: 409,
        error: formatMediaInUseError(summary.usages, summary.totalUsages),
        usages: summary.usages,
      };
    }
    throw error;
  }

  if (outcome.kind === "not-found") {
    return { ok: false, status: 404, error: "Gambar tidak ditemukan." };
  }
  if (outcome.kind === "in-use") {
    return {
      ok: false,
      status: 409,
      error: formatMediaInUseError(outcome.usages, outcome.totalUsages),
      usages: outcome.usages,
    };
  }

  const key = outcome.media.storageKey;
  // Extra guard: never remove physical file if any other DB row references the same storageKey.
  const stillReferenced = await db.media.count({ where: { storageKey: key } });
  if (stillReferenced === 0) {
    await getMediaStorage()
      .remove(key)
      .catch((error: unknown) => console.warn(`[media] berkas ${key} tidak terhapus: ${error instanceof Error ? error.message : String(error)}`));
  }
  return { ok: true, storageKey: key };
}

/** Original file name, for display only: no folders, no control characters. */
export function safeOriginalName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200) || "gambar";
}

export async function recentMedia(
  db: PrismaClient,
  query = "",
  limit = 30,
  folder?: string | null,
): Promise<MediaDto[]> {
  const q = query.trim().slice(0, 100);
  const conditions: Prisma.MediaWhereInput[] = [];
  if (q) {
    // Case-insensitive: the columns use the utf8mb4_unicode_ci collation.
    conditions.push({
      OR: [
        { title: { contains: q } },
        { alt: { contains: q } },
        { caption: { contains: q } },
        { credit: { contains: q } },
        { originalName: { contains: q } },
      ],
    });
  }
  const cleanFolder = folder?.trim() ?? "";
  if (cleanFolder === "none" || cleanFolder === "tanpa-folder") {
    conditions.push({ folderId: null });
  } else if (cleanFolder && z.uuid().safeParse(cleanFolder).success) {
    conditions.push({ folderId: cleanFolder });
  }
  const where: Prisma.MediaWhereInput = conditions.length > 0 ? { AND: conditions } : {};
  const rows = await db.media.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 60),
    include: mediaUsageInclude,
  });
  return rows.map((row) => {
    const { usages, totalUsages } = summarizeMediaUsage(row);
    return {
      ...toMediaDto(row),
      usages,
      totalUsages,
    };
  });
}

export async function mediaByIds(db: PrismaClient | Prisma.TransactionClient, ids: string[]): Promise<Map<string, MediaDto>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await db.media.findMany({ where: { id: { in: unique } } });
  return new Map(rows.map((m) => [m.id, toMediaDto(m)]));
}
