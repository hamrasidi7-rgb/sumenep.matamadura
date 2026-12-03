import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { refreshPublicArticles } from "@/server/articles/public";
import { jsonResponse, requireAdminApi } from "@/server/auth/api";
import { getDb } from "@/server/db";
import { deleteMedia, MediaError, mediaMetaSchema, updateMediaMeta } from "@/server/media/service";

// Update metadata (PATCH) or delete one image (DELETE: database row + file on disk).
// Same-origin + valid session only (requireAdminApi). An image still in use is
// refused with 409 and returns the list of referencing content.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateMediaConsumers() {
  refreshPublicArticles();
  revalidatePath("/admin/media");
  revalidatePath("/admin/artikel");
  revalidatePath("/admin/penulis");
  revalidatePath("/admin");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { id } = await params;
  if (!UUID.test(id)) return jsonResponse({ error: "Gambar tidak ditemukan." }, 404);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Kiriman JSON tidak valid." }, 400);
  }
  const parsed = mediaMetaSchema.safeParse(payload);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Metadata gambar tidak valid." }, 422);
  }

  try {
    const media = await updateMediaMeta(getDb(), id, parsed.data, {
      adminId: guard.session.admin.id,
      ip: guard.ip,
      userAgent: guard.userAgent,
    });
    revalidateMediaConsumers();
    return jsonResponse({ ok: true, media });
  } catch (error) {
    if (error instanceof MediaError) return jsonResponse({ error: error.message }, 422);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return jsonResponse({ error: "Gambar tidak ditemukan." }, 404);
    }
    throw error;
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi(request);
  if ("response" in guard) return guard.response;
  const { id } = await params;
  if (!UUID.test(id)) return jsonResponse({ error: "Gambar tidak ditemukan." }, 404);
  const result = await deleteMedia(getDb(), id, {
    adminId: guard.session.admin.id,
    ip: guard.ip,
    userAgent: guard.userAgent,
  });
  if (!result.ok) {
    return jsonResponse({ error: result.error, ...(result.usages ? { usages: result.usages } : {}) }, result.status);
  }
  revalidateMediaConsumers();
  return jsonResponse({ ok: true });
}
