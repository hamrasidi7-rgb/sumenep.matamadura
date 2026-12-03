import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ArticleBlock } from "@/content/types";
import {
  extractEntities,
  extractLinkedArticleSlugs,
  normalizeTags,
  rankRecommendations,
  resolveBacaJugaSlots,
  type RecommendationCandidate,
} from "@/lib/baca-juga";

const HERO = { src: "/media/2026/11/sample.webp", width: 1200, height: 750, alt: "Foto berita" };

function makeCand(partial: Partial<RecommendationCandidate> & { slug: string; title: string }): RecommendationCandidate {
  return {
    standfirst: "",
    bodySnippet: "",
    tags: [],
    publishedAt: "2026-11-25T00:00:00.000Z",
    readingMinutes: 4,
    hero: HERO,
    ...partial,
  };
}

function makeParagraphs(count: number, overrides: Record<number, ArticleBlock> = {}): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  for (let i = 0; i < count; i++) {
    blocks.push(
      overrides[i] ?? {
        type: "paragraph",
        content: [{ text: `Paragraf ke-${i + 1} tentang liputan khusus Kabupaten Sumenep.` }],
      },
    );
  }
  return blocks;
}

describe("baca-juga recommendation engine", () => {
  const NOW = new Date("2026-12-03T09:00:00.000Z");

  // 15-article multi-category, multi-year archive (2022-2026)
  const ARCHIVE: RecommendationCandidate[] = [
    makeCand({
      slug: "blok-migas-sumenep-skk-migas-2026",
      title: "Blok Migas Sumenep Mati Suri, SKK Migas Baru Menegur Setelah 18 Bulan",
      standfirst: "Blok Sepanjang dan Pagerungan di Kepulauan Sumenep terhenti produksinya sejak akhir 2024.",
      bodySnippet: "SKK Migas menegur operator MGA Utama Energi terkait produksi minyak di Blok Sepanjang dan Pagerungan, Kepulauan Sumenep.",
      kanal: "ekonomi",
      rubrik: "suara-kepulauan",
      section: { slug: "suara-kepulauan", kind: "rubrik", name: "Suara Kepulauan", description: "" },
      tags: ["Blok Migas Sumenep", "Migas, SKK Migas, MGA Utama Energi"],
      publishedAt: "2026-12-03T08:00:00.000Z",
    }),
    makeCand({
      slug: "arsip-2023-skk-migas-pagerungan-dan-dana-bagi-hasil",
      title: "Arsip 2023: SKK Migas Evaluasi Produksi Blok Pagerungan dan Dana Bagi Hasil Migas",
      standfirst: "Pemerintah daerah mendesak transparansi dana bagi hasil migas dari Blok Pagerungan dan Blok Sepanjang.",
      bodySnippet: "Kontraktor migas bersama SKK Migas membahas penurunan lifting di Blok Pagerungan dan dampaknya terhadap APBD Sumenep.",
      kanal: "ekonomi",
      rubrik: "suara-kepulauan",
      section: { slug: "suara-kepulauan", kind: "rubrik", name: "Suara Kepulauan", description: "" },
      tags: ["SKK Migas", "Blok Migas Sumenep", "Dana Bagi Hasil"],
      publishedAt: "2023-05-14T06:00:00.000Z",
    }),
    makeCand({
      slug: "arsip-2024-nelayan-sapeken-dampak-eksplorasi-migas",
      title: "Nelayan Sapeken Tagih Kompensasi Eksplorasi Blok Migas Kepulauan",
      standfirst: "Warga kepulauan menilai aktivitas eksplorasi migas belum memberi manfaat ekonomi merata.",
      bodySnippet: "Perwakilan nelayan Sapeken dan Kangean meminta SKK Migas membuka data tanggung jawab sosial perusahaan migas.",
      kanal: "ekonomi",
      rubrik: "suara-kepulauan",
      section: { slug: "suara-kepulauan", kind: "rubrik", name: "Suara Kepulauan", description: "" },
      tags: ["Migas", "Sapeken", "Kepulauan"],
      publishedAt: "2024-09-10T06:00:00.000Z",
    }),
    makeCand({
      slug: "bupati-fauzi-tagih-dana-khusus-migas-2026",
      title: "Bupati Fauzi Tagih Dana Khusus Kepulauan hingga Bagi Hasil Migas",
      standfirst: "Bupati Fauzi menyuarakan keadilan fiskal bagi daerah penghasil migas di ujung timur Madura.",
      bodySnippet: "Dalam forum daerah kepulauan, Bupati Fauzi menekankan pentingnya dana bagi hasil migas untuk infrastruktur laut.",
      kanal: "politik-pemerintahan",
      rubrik: "membaca-sumenep",
      section: { slug: "membaca-sumenep", kind: "rubrik", name: "Membaca Sumenep", description: "" },
      tags: ["Bupati Fauzi", "Migas", "Kepulauan"],
      publishedAt: "2026-11-30T06:00:00.000Z",
    }),
    makeCand({
      slug: "arsip-2022-sejarah-blok-sepanjang-dan-kangean",
      title: "Jejak Panjang Eksploitasi Blok Sepanjang dan Kangean sejak 1990-an",
      standfirst: "Kilas balik kontrak bagi hasil migas di perairan Kangean dan Sepanjang.",
      bodySnippet: "Sejak dekade 1990-an, cadangan minyak dan gas di Blok Sepanjang menjadi penopang energi nasional.",
      kanal: "ekonomi",
      rubrik: "membaca-sumenep",
      section: { slug: "membaca-sumenep", kind: "rubrik", name: "Membaca Sumenep", description: "" },
      tags: ["Blok Sepanjang", "Migas"],
      publishedAt: "2022-08-20T06:00:00.000Z",
    }),
    makeCand({
      slug: "mid-2026-apbd-sumenep-dan-pendapatan-migas",
      title: "Proyeksi APBD dan Sumbangan Sektor Migas Tahun Anggaran Berjalan",
      standfirst: "DPRD menyoroti target pendapatan daerah dari sektor energi dan migas.",
      bodySnippet: "Komisi ekonomi DPRD mengevaluasi realisasi pendapatan sektor migas dan dampaknya terhadap belanja publik.",
      kanal: "ekonomi",
      rubrik: "catatan-sumenep",
      section: { slug: "catatan-sumenep", kind: "rubrik", name: "Catatan Sumenep", description: "" },
      tags: ["APBD", "Migas", "DPRD Sumenep"],
      publishedAt: "2026-03-15T06:00:00.000Z",
    }),
    makeCand({
      slug: "dprd-panggil-operator-migas-sumenep",
      title: "DPRD Sumenep Jadwalkan Pemanggilan Operator Blok Migas Kepulauan",
      standfirst: "Komisi II DPRD menilai produksi yang terhenti merugikan daerah.",
      bodySnippet: "Ketua komisi mendesak SKK Migas dan operator menjelaskan penyebab berhentinya produksi selama 18 bulan.",
      kanal: "politik-pemerintahan",
      rubrik: "suara-kepulauan",
      section: { slug: "suara-kepulauan", kind: "rubrik", name: "Suara Kepulauan", description: "" },
      tags: ["DPRD Sumenep", "SKK Migas", "Blok Migas Sumenep"],
      publishedAt: "2026-12-01T06:00:00.000Z",
    }),
    makeCand({
      slug: "energi-terbarukan-pulau-gili-genting",
      title: "Transisi Energi Listrik Tenaga Surya di Pulau Gili Genting",
      standfirst: "Pembangkit surya membantu pasokan listrik warga kepulauan.",
      bodySnippet: "Warga pulau terluar mulai memanfaatkan pembangkit surya untuk menggerakkan ekonomi perikanan.",
      kanal: "ekonomi",
      rubrik: "suara-kepulauan",
      section: { slug: "suara-kepulauan", kind: "rubrik", name: "Suara Kepulauan", description: "" },
      tags: ["Energi", "Kepulauan", "Gili Genting"],
      publishedAt: "2026-10-10T06:00:00.000Z",
    }),
    makeCand({
      slug: "menakar-cabup-pkb-sumenep",
      title: "Setelah Bupati Fauzi, Apa Giliran PKB? Menakar Cabup PKB Sumenep",
      standfirst: "Membaca peta kekuatan PKB menuju pemilihan kepala daerah.",
      bodySnippet: "Konstelasi politik PKB di DPRD Sumenep mulai menghangat menjelang pilkada mendatang.",
      kanal: "politik-pemerintahan",
      rubrik: "catatan-sumenep",
      section: { slug: "catatan-sumenep", kind: "rubrik", name: "Catatan Sumenep", description: "" },
      tags: ["PKB Sumenep", "Pilkada Sumenep", "Cabup PKB"],
      publishedAt: "2026-11-25T06:00:00.000Z",
    }),
    makeCand({
      slug: "herman-dali-kusuma-politisi-pkb",
      title: "Sakit Seorang Diri",
      standfirst: "Catatan personal tentang ketabahan seorang tokoh politik.",
      bodySnippet: "Herman Dali Kusuma dikenal sebagai politisi PKB dan mantan Ketua DPRD Sumenep.",
      kanal: "profil-sumenep",
      rubrik: "orang-sumenep",
      section: { slug: "orang-sumenep", kind: "rubrik", name: "Orang Sumenep", description: "" },
      tags: ["Herman Dali Kusuma", "Politisi PKB", "Eks Ketua DPRD Sumenep"],
      publishedAt: "2026-11-25T05:00:00.000Z",
    }),
    makeCand({
      slug: "wisuda-468-sarjana-upi-sumenep",
      title: "Ketika Saronen Mengiringi Lahirnya 468 Sarjana UPI Sumenep",
      standfirst: "Alunan saronen mengiringi wisuda mahasiswa UPI Sumenep.",
      bodySnippet: "Seni tradisional saronen berpadu dengan tradisi akademik perguruan tinggi di Kota Keris.",
      kanal: "pendidikan",
      rubrik: "membaca-sumenep",
      section: { slug: "membaca-sumenep", kind: "rubrik", name: "Membaca Sumenep", description: "" },
      tags: ["UPI Sumenep, Wisuda 2026, Saronen", "Wisuda UPI Sumenep"],
      publishedAt: "2026-11-28T06:00:00.000Z",
    }),
    makeCand({
      slug: "guru-kemuliaan-ilmu-keteladanan",
      title: "Guru: Antara Kemuliaan Ilmu dan Krisis Keteladanan",
      standfirst: "Menimbang jasa, adab, dan tanggung jawab moral pendidik.",
      bodySnippet: "Pendidikan yang bermutu bertumpu pada keteladanan guru di ruang kelas maupun masyarakat.",
      kanal: "pendidikan",
      rubrik: "catatan-sumenep",
      section: { slug: "catatan-sumenep", kind: "rubrik", name: "Catatan Sumenep", description: "" },
      tags: ["Guru", "Pendidikan", "Kamalil Ersyad"],
      publishedAt: "2026-11-25T04:00:00.000Z",
    }),
    makeCand({
      slug: "gili-iyang-terapi-oksigen-wisata-kesehatan",
      title: "Gili Iyang dan Terapi Oksigen untuk Kebangkitan Wisata Kesehatan",
      standfirst: "Potensi Pulau Gili Iyang dengan kadar oksigen terbaik.",
      bodySnippet: "Pulau Gili Iyang di kawasan kepulauan menyimpan daya tarik wisata kesehatan dan terapi oksigen alami.",
      kanal: "kesehatan",
      rubrik: "jalan-jalan-sumenep",
      section: { slug: "jalan-jalan-sumenep", kind: "rubrik", name: "Jalan-Jalan Sumenep", description: "" },
      tags: ["Gili Iyang, Terapi Oksigen, Wisata"],
      publishedAt: "2026-11-24T06:00:00.000Z",
    }),
    makeCand({
      slug: "arsip-2023-festival-keris-tradisi-empu",
      title: "Festival Keris Aeng Tong-Tong Merawat Warisan Empu",
      standfirst: "Ratusan perajin keris memamerkan karya pusaka di Desa Aeng Tong-Tong.",
      bodySnippet: "Tradisi menempa bilah keris di Aeng Tong-Tong menjadi identitas budaya unggulan.",
      kanal: "profil-sumenep",
      rubrik: "jalan-jalan-sumenep",
      section: { slug: "jalan-jalan-sumenep", kind: "rubrik", name: "Jalan-Jalan Sumenep", description: "" },
      tags: ["Keris", "Aeng Tong-Tong", "Budaya"],
      publishedAt: "2023-10-12T06:00:00.000Z",
    }),
    makeCand({
      slug: "kuliner-kaldu-kokot-resep-klasik",
      title: "Kaldu Kokot dan Resep Klasik Dapur Pesisir",
      standfirst: "Cita rasa kacang hijau dan kikil sapi khas dapur pesisir.",
      bodySnippet: "Hidangan kaldu kokot disajikan hangat bersama singkong tumbuk di warung legendaris.",
      kanal: "profil-sumenep",
      rubrik: "jalan-jalan-sumenep",
      section: { slug: "jalan-jalan-sumenep", kind: "rubrik", name: "Jalan-Jalan Sumenep", description: "" },
      tags: ["Kaldu Kokot", "Kuliner"],
      publishedAt: "2025-02-01T06:00:00.000Z",
    }),
  ];

  it("normalizes comma-separated editor tags and extracts entities", () => {
    const tags = normalizeTags(["Blok Migas Sumenep", "Migas, Sumenep, SKK Migas, MGA Utama"]);
    assert.deepEqual(tags, ["blok migas sumenep", "migas", "sumenep", "skk migas", "mga utama"]);

    const entities = extractEntities("SKK Migas menegur operator di Blok Sepanjang bersama Bupati Fauzi dan DPRD.");
    assert.ok(entities.includes("skk"));
    assert.ok(entities.includes("dprd"));
    assert.ok(entities.includes("bupati fauzi"));
    assert.ok(entities.includes("blok sepanjang"));
  });

  it("returns max 3 top + max 3 bottom = max 6 distinct Baca Juga, surfacing older contextual archive articles", () => {
    const current = ARCHIVE[0]; // blok-migas-sumenep-skk-migas-2026
    const res = rankRecommendations(current, ARCHIVE, { now: NOW });

    assert.equal(res.top.length, 3);
    assert.equal(res.bottom.length, 3);

    const allSlugs = [...res.top, ...res.bottom, ...res.related].map((a) => a.slug);
    assert.ok(!allSlugs.includes(current.slug), "never recommends self");
    assert.equal(new Set(allSlugs).size, allSlugs.length, "zero duplicate URLs across top, bottom, and related");

    const bacaJugaSlugs = [...res.top, ...res.bottom].map((a) => a.slug);
    // Must prioritize migas / SKK Migas / Blok Pagerungan / Blok Sepanjang topics over unrelated kuliner/keris
    assert.ok(!bacaJugaSlugs.includes("kuliner-kaldu-kokot-resep-klasik"));
    assert.ok(!bacaJugaSlugs.includes("arsip-2023-festival-keris-tradisi-empu"));

    // Older contextual archive (>1 year old: 2022/2023/2024) MUST surface among the 6 Baca Juga items
    const oldArchiveInBacaJuga = [...res.top, ...res.bottom].filter(
      (a) => Date.parse(a.publishedAt) < Date.parse("2025-01-01T00:00:00.000Z"),
    );
    assert.ok(oldArchiveInBacaJuga.length >= 1, "older relevant archive articles must surface for context");
  });

  it("is strictly deterministic (never random)", () => {
    const current = ARCHIVE[0];
    const run1 = rankRecommendations(current, ARCHIVE, { now: NOW });
    const run2 = rankRecommendations(current, ARCHIVE, { now: NOW });
    assert.deepEqual(run1, run2);
  });

  it("connects articles via shared political entities (PKB / DPRD) even across different kanals", () => {
    const current = ARCHIVE.find((a) => a.slug === "herman-dali-kusuma-politisi-pkb")!;
    const res = rankRecommendations(current, ARCHIVE, { now: NOW });
    assert.equal(res.top[0]?.slug, "menakar-cabup-pkb-sumenep");
  });

  it("excludes articles already linked inline inside the article body", () => {
    const body: ArticleBlock[] = [
      {
        type: "paragraph",
        content: [
          { text: "Lihat juga " },
          { text: "laporan sebelumnya", href: "/sumenep/artikel/dprd-panggil-operator-migas-sumenep" },
          { text: "." },
        ],
      },
    ];
    const linked = extractLinkedArticleSlugs(body);
    assert.ok(linked.has("dprd-panggil-operator-migas-sumenep"));

    const res = rankRecommendations(ARCHIVE[0], ARCHIVE, { excludeSlugs: linked, now: NOW });
    const allSlugs = [...res.top, ...res.bottom, ...res.related].map((a) => a.slug);
    assert.ok(!allSlugs.includes("dprd-panggil-operator-migas-sumenep"));
  });

  it("returns fewer than 3 items when fewer relevant articles exist (never pads with unrelated articles)", () => {
    const isolated = makeCand({
      slug: "astronomi-gerhana-matahari-total",
      title: "Fenomena Astronomi Gerhana Matahari Total di Observatorium",
      standfirst: "Pengamatan teleskop gerhana matahari oleh komunitas astronomi.",
      bodySnippet: "Teleskop optik merekam korona matahari selama fase totalitas gerhana.",
      kanal: "sains-khusus",
      rubrik: "observatorium",
      tags: ["Astronomi", "Gerhana"],
    });
    const oneMatch = makeCand({
      slug: "gerhana-bulan-parsial-observatorium",
      title: "Pengamatan Gerhana Bulan Parsial Melalui Teleskop",
      standfirst: "Komunitas astronomi membuka pengamatan malam hari.",
      bodySnippet: "Teleskop observatorium menangkap bayangan umbra bumi.",
      kanal: "sains-khusus",
      rubrik: "observatorium",
      tags: ["Astronomi", "Gerhana"],
    });
    const unrelated = makeCand({
      slug: "resep-soto-kikil-tradisional",
      title: "Resep Soto Kikil Tradisional Bumbu Rempah",
      standfirst: "Racikan kunyit, jahe, dan serai untuk kuah hangat.",
      bodySnippet: "Kikil direbus perlahan agar empuk dan gurih.",
      kanal: "kuliner",
      rubrik: "dapur",
      tags: ["Kuliner", "Soto"],
    });

    const res = rankRecommendations(isolated, [isolated, oneMatch, unrelated], { now: NOW });
    assert.equal(res.top.length, 1);
    assert.equal(res.top[0].slug, "gerhana-bulan-parsial-observatorium");
    assert.equal(res.bottom.length, 0);
    assert.equal(res.related.length, 0);
  });

  it("splits 5 available articles as 3 top + 2 bottom with 0 duplicates", () => {
    const sixArticles = ARCHIVE.slice(0, 6);
    const res = rankRecommendations(sixArticles[0], sixArticles, { now: NOW });
    assert.equal(res.top.length, 3);
    assert.equal(res.bottom.length, 2);
    assert.equal(res.related.length, 0);
    const slugs = [...res.top, ...res.bottom].map((a) => a.slug);
    assert.equal(new Set(slugs).size, 5);
    assert.ok(!slugs.includes(sixArticles[0].slug));
  });
});

describe("resolveBacaJugaSlots", () => {
  it("places Position 1 after paragraph 3 or 4 and Position 2 in the lower third of long articles", () => {
    const blocks = makeParagraphs(22);
    const slots = resolveBacaJugaSlots(blocks, true, true);
    assert.equal(slots.topAfterIndex, 2); // after 3rd paragraph
    assert.ok(slots.bottomAfterIndex !== null);
    assert.ok(slots.bottomAfterIndex >= 12 && slots.bottomAfterIndex <= 20, `unexpected bottom slot: ${slots.bottomAfterIndex}`);
    assert.notEqual(slots.topAfterIndex, slots.bottomAfterIndex);
  });

  it("avoids breaking after a paragraph ending with a colon", () => {
    const blocks = makeParagraphs(12, {
      2: { type: "paragraph", content: [{ text: "Berikut rincian lengkapnya:" }] },
    });
    const slots = resolveBacaJugaSlots(blocks, true, true);
    assert.equal(slots.topAfterIndex, 3); // skips p3 ending with ":", uses p4
  });

  it("prefers inserting right before a subheading when available at p3/p4", () => {
    const blocks = makeParagraphs(12, {
      4: { type: "heading", level: 2, id: "subjudul", content: [{ text: "Subjudul" }] },
    });
    const slots = resolveBacaJugaSlots(blocks, true, true);
    assert.equal(slots.topAfterIndex, 3); // right before heading at index 4
  });

  it("handles short articles (3 paragraphs) cleanly without colliding top and bottom slots", () => {
    const blocks = makeParagraphs(3);
    const slots = resolveBacaJugaSlots(blocks, true, true);
    assert.equal(slots.topAfterIndex, 0); // after p1
    assert.equal(slots.bottomAfterIndex, 2); // at bottom of body
    assert.notEqual(slots.topAfterIndex, slots.bottomAfterIndex);
  });
});
