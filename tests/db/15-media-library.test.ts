import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import sharp from "sharp";

import { publicArticleView } from "@/server/articles/view";
import {
  createMediaFolder,
  deleteMediaFolder,
  listMediaLibrary,
  renameMediaFolder,
} from "@/server/media/library";
import {
  cropExistingMediaToFeatured,
  deleteMedia,
  MediaError,
  recentMedia,
  updateMediaMeta,
  uploadImage,
} from "@/server/media/service";
import { getMediaStorage } from "@/server/media/storage";

import { connect, resetData } from "../helpers/db";
import { insertAdmin, makeAuthor } from "../helpers/fixtures";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "sumenep-media-lib-"));
process.env.MEDIA_ROOT = root;

const { owner, app, close } = connect();
const actor = { adminId: 1 };

const makePng = (r: number, g: number, b: number) =>
  sharp({ create: { width: 120, height: 90, channels: 3, background: { r, g, b } } }).png().toBuffer();

before(async () => {
  await resetData(owner);
  await insertAdmin(owner);
});

after(async () => {
  await close();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("media folders & library queries (Fase 5 DB)", () => {
  test("create, duplicate-guard, rename, upload-with-folder, move, and delete folder keeps media safe", async () => {
    const f1 = await createMediaFolder(app, { name: "Kepulauan" }, actor);
    assert.equal(f1.ok, true);
    if (!f1.ok) throw new Error("expected folder");

    const dup = await createMediaFolder(app, { name: "Kepulauan" }, actor);
    assert.equal(dup.ok, false);

    const f2 = await createMediaFolder(app, { name: "Arsip Foto" }, actor);
    assert.equal(f2.ok, true);
    if (!f2.ok) throw new Error("expected second folder");

    const dupRename = await renameMediaFolder(app, f2.folder.id, { name: "Kepulauan" }, actor);
    assert.equal(dupRename.ok, false);

    const renamed = await renameMediaFolder(app, f2.folder.id, { name: "Arsip Redaksi" }, actor);
    assert.equal(renamed.ok, true);
    if (!renamed.ok) throw new Error("expected rename");
    assert.equal(renamed.folder.name, "Arsip Redaksi");

    // Upload image directly into folder 1 + another without folder
    const { media: m1 } = await uploadImage(
      app,
      { name: "pulau.png", bytes: await makePng(10, 90, 140) },
      { alt: "Dermaga Kalianget", folderId: f1.folder.id },
      actor,
    );
    const { media: m2 } = await uploadImage(
      app,
      { name: "kota.png", bytes: await makePng(190, 80, 40) },
      { alt: "Masjid Jamik" },
      actor,
    );

    assert.equal(m1.folderId, f1.folder.id);
    assert.equal(m2.folderId, null);

    // Invalid folder rejection before write
    await assert.rejects(
      uploadImage(
        app,
        { name: "bad.png", bytes: await makePng(3, 3, 3) },
        { alt: "Gagal", folderId: "11111111-1111-4111-8111-111111111111" },
        actor,
      ),
      MediaError,
    );

    // Assign m2 into a folder, mark m1 as used via Article heroMediaId + Author avatar
    const updatedM2 = await updateMediaMeta(
      app,
      m2.id,
      { alt: "Masjid Jamik Sumenep", folderId: f1.folder.id },
      actor,
    );
    assert.equal(updatedM2.folderId, f1.folder.id);

    const author = await makeAuthor(owner, "tim-liputan");
    const kanal = await owner.section.create({ data: { kind: "KANAL", slug: "daerah", name: "Daerah" } });
    await owner.article.create({
      data: {
        slug: "berita-uji-media",
        title: "Berita Uji Media",
        kanalId: kanal.id,
        authorId: author.id,
        heroMediaId: m1.id,
        body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Isi." }] }] },
      },
    });

    // Query library metrics & filters
    const full = await listMediaLibrary(app, { q: "", folder: "semua", usage: "semua", page: 1 });
    assert.equal(full.stats.totalCount, 2);
    assert.equal(full.stats.usedCount, 1);
    assert.equal(full.stats.unusedCount, 1);
    assert.equal(full.stats.withoutFolderCount, 0);
    assert.ok(full.stats.totalBytes > 0);

    const usedOnly = await listMediaLibrary(app, { q: "", folder: "semua", usage: "dipakai", page: 1 });
    assert.equal(usedOnly.filteredTotal, 1);
    assert.equal(usedOnly.items[0]?.id, m1.id);
    assert.equal(usedOnly.items[0]?.totalUsages, 1);
    assert.equal(usedOnly.items[0]?.usages[0]?.label, "Berita Uji Media");

    // Used image cannot be deleted (409)
    const blocked = await deleteMedia(app, m1.id, actor);
    assert.equal(blocked.ok, false);
    if (blocked.ok) throw new Error("expected 409");
    assert.equal(blocked.status, 409);

    // Deleting folder moves media cleanly to "tanpa-folder" without deleting images
    const delFolder = await deleteMediaFolder(app, f1.folder.id, actor);
    assert.equal(delFolder.ok, true);
    if (!delFolder.ok) throw new Error("expected folder deleted");
    assert.equal(delFolder.movedCount, 2);

    const afterFolderDelete = await listMediaLibrary(app, {
      q: "",
      folder: "tanpa-folder",
      usage: "semua",
      page: 1,
    });
    assert.equal(afterFolderDelete.filteredTotal, 2);
    assert.equal(afterFolderDelete.stats.withoutFolderCount, 2);

    // Unused image m2 can be deleted cleanly
    const deletedM2 = await deleteMedia(app, m2.id, actor);
    assert.equal(deletedM2.ok, true);

    assert.equal(await owner.activityLog.count({ where: { action: "media.folder_create" } }), 2);
    assert.equal(await owner.activityLog.count({ where: { action: "media.folder_rename" } }), 1);
    assert.equal(await owner.activityLog.count({ where: { action: "media.folder_delete" } }), 1);
  });

  test("8 scenarios: title metadata, duplicate upload, delete guard with article info, legacy edit without touching file, re-select, and featured article integration", async () => {
    await resetData(owner);
    await insertAdmin(owner);

    const photoBytes = await sharp({
      create: { width: 1600, height: 1000, channels: 3, background: { r: 44, g: 110, b: 140 } },
    })
      .jpeg({ quality: 90 })
      .toBuffer();

    // 1. Upload foto baru dengan judul, alt, caption, kredit
    const up1 = await uploadImage(
      app,
      { name: "IMG_20261203_001.jpg", bytes: photoBytes },
      {
        title: "Rapat Paripurna DPRD Sumenep",
        alt: "Suasana rapat paripurna DPRD Sumenep",
        caption: "Rapat paripurna membahas APBD 2027",
        credit: "Foto: Redaksi Mata Madura",
      },
      actor,
    );
    assert.equal(up1.duplicate, false);
    assert.equal(up1.media.title, "Rapat Paripurna DPRD Sumenep");
    assert.equal(up1.media.originalName, "IMG_20261203_001.jpg");
    assert.equal(up1.media.alt, "Suasana rapat paripurna DPRD Sumenep");
    assert.equal(up1.media.caption, "Rapat paripurna membahas APBD 2027");
    assert.equal(up1.media.credit, "Foto: Redaksi Mata Madura");

    // 2. Upload dua foto dengan file yang sama -> deduplikasi aman, tidak duplikasi baris/file, tidak merusak metadata lama
    const upDup = await uploadImage(
      app,
      { name: "salinan-rapat.jpg", bytes: photoBytes },
      { title: "Judul Berbeda", alt: "Alt berbeda" },
      actor,
    );
    assert.equal(upDup.duplicate, true);
    assert.equal(upDup.media.id, up1.media.id);
    assert.equal(upDup.media.title, "Rapat Paripurna DPRD Sumenep");
    assert.equal(await owner.media.count(), 1);

    // Crop 1200x750 (16:10) dari foto asli mempertahankan seluruh metadata (judul, alt, caption, kredit)
    const featured = await cropExistingMediaToFeatured(app, up1.media.id, { focalX: 50, focalY: 50 }, actor);
    assert.equal(featured.duplicate, false);
    assert.deepEqual([featured.media.width, featured.media.height], [1200, 750]);
    assert.equal(featured.media.title, "Rapat Paripurna DPRD Sumenep");
    assert.equal(featured.media.alt, "Suasana rapat paripurna DPRD Sumenep");
    assert.equal(featured.media.caption, "Rapat paripurna membahas APBD 2027");
    assert.equal(featured.media.credit, "Foto: Redaksi Mata Madura");

    // 3. Menghapus foto yang tidak digunakan -> DB & file fisik terhapus
    const unusedBytes = await makePng(12, 180, 90);
    const unused = await uploadImage(
      app,
      { name: "foto-sementara.png", bytes: unusedBytes },
      { title: "Foto Sementara" },
      actor,
    );
    const unusedRow = await owner.media.findUniqueOrThrow({ where: { id: unused.media.id } });
    assert.ok(await getMediaStorage().get(unusedRow.storageKey), "file fisik ada sebelum dihapus");
    const delOk = await deleteMedia(app, unused.media.id, actor);
    assert.equal(delOk.ok, true);
    assert.equal(await owner.media.count({ where: { id: unused.media.id } }), 0);
    assert.equal(await getMediaStorage().get(unusedRow.storageKey), null, "file fisik terhapus dari storage");

    // 4. Mencoba menghapus foto yang masih digunakan artikel -> dicegah (409) & tampil info artikel pemakai
    const author = await makeAuthor(owner, "redaksi-uji");
    const kanal = await owner.section.create({ data: { kind: "KANAL", slug: "politik", name: "Politik" } });
    await owner.article.create({
      data: {
        slug: "rapat-paripurna-apbd-sumenep",
        title: "Rapat Paripurna Bahas APBD Sumenep",
        standfirst: "Pembahasan anggaran daerah.",
        status: "PUBLISHED",
        publishedAt: new Date(Date.now() - 60_000),
        kanalId: kanal.id,
        authorId: author.id,
        heroMediaId: featured.media.id,
        body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Isi berita." }] }] },
      },
    });

    const featuredRowBefore = await owner.media.findUniqueOrThrow({ where: { id: featured.media.id } });
    const delBlocked = await deleteMedia(app, featured.media.id, actor);
    assert.equal(delBlocked.ok, false);
    if (delBlocked.ok) throw new Error("expected blocked delete");
    assert.equal(delBlocked.status, 409);
    assert.match(delBlocked.error, /Rapat Paripurna Bahas APBD Sumenep/);
    assert.ok(delBlocked.usages?.some((u) => u.label === "Rapat Paripurna Bahas APBD Sumenep"));
    assert.ok(await getMediaStorage().get(featuredRowBefore.storageKey), "file fisik tetap utuh");

    // 5. Mengedit judul dan alt foto lama (yang awalnya belum punya judul) tanpa mengubah/merusak file asli
    const legacyBytes = await makePng(200, 140, 60);
    const legacy = await uploadImage(app, { name: "arsip-lama-2024.png", bytes: legacyBytes }, { alt: "" }, actor);
    assert.equal(legacy.media.title, "");
    const legacyRowBefore = await owner.media.findUniqueOrThrow({ where: { id: legacy.media.id } });
    const legacyFileBefore = await getMediaStorage().get(legacyRowBefore.storageKey);
    assert.ok(legacyFileBefore);

    const editedLegacy = await updateMediaMeta(
      app,
      legacy.media.id,
      {
        title: "Pelabuhan Kalianget 2024",
        alt: "Kapal penumpang di Pelabuhan Kalianget",
        caption: "Arsip dermaga Kalianget",
        credit: "Foto: Arsip Redaksi",
      },
      actor,
    );
    assert.equal(editedLegacy.title, "Pelabuhan Kalianget 2024");
    assert.equal(editedLegacy.originalName, "arsip-lama-2024.png");
    assert.equal(editedLegacy.alt, "Kapal penumpang di Pelabuhan Kalianget");
    assert.equal(editedLegacy.caption, "Arsip dermaga Kalianget");
    assert.equal(editedLegacy.credit, "Foto: Arsip Redaksi");
    const legacyRowAfter = await owner.media.findUniqueOrThrow({ where: { id: legacy.media.id } });
    assert.equal(legacyRowAfter.storageKey, legacyRowBefore.storageKey);
    assert.equal(legacyRowAfter.sha256, legacyRowBefore.sha256);
    const legacyFileAfter = await getMediaStorage().get(legacyRowAfter.storageKey);
    assert.ok(legacyFileAfter && Buffer.compare(legacyFileBefore, legacyFileAfter) === 0, "file gambar asli tidak berubah");

    // 6 & 7. Memilih kembali foto dari Media Library (picker & library search by title) -> semua metadata tersedia
    const pickerSearch = await recentMedia(app, "Kalianget", 30);
    assert.equal(pickerSearch.length, 1);
    assert.equal(pickerSearch[0].id, legacy.media.id);
    assert.equal(pickerSearch[0].title, "Pelabuhan Kalianget 2024");
    assert.equal(pickerSearch[0].originalName, "arsip-lama-2024.png");
    assert.equal(pickerSearch[0].alt, "Kapal penumpang di Pelabuhan Kalianget");
    assert.equal(pickerSearch[0].caption, "Arsip dermaga Kalianget");
    assert.equal(pickerSearch[0].credit, "Foto: Arsip Redaksi");

    const libSearch = await listMediaLibrary(app, { q: "Paripurna", folder: "semua", usage: "dipakai", page: 1 });
    assert.equal(libSearch.items.length, 1);
    assert.equal(libSearch.items[0].id, featured.media.id);
    assert.equal(libSearch.items[0].title, "Rapat Paripurna DPRD Sumenep");
    assert.equal(libSearch.items[0].usages[0]?.label, "Rapat Paripurna Bahas APBD Sumenep");

    // 8. Gambar utama artikel tetap berfungsi dengan metadata lengkap setelah diterapkan
    const articleView = await publicArticleView(app, "rapat-paripurna-apbd-sumenep");
    assert.ok(articleView);
    assert.equal(articleView.hero.width, 1200);
    assert.equal(articleView.hero.height, 750);
    assert.equal(articleView.hero.alt, "Suasana rapat paripurna DPRD Sumenep");
    assert.equal(articleView.hero.caption, "Rapat paripurna membahas APBD 2027");
    assert.equal(articleView.hero.credit, "Foto: Redaksi Mata Madura");
    assert.ok(articleView.hero.src.endsWith(".webp"));
  });
});
