import type { ArticleBlock, Inline, MediaAsset, Section } from "@/content/types";
import { inlineText } from "@/lib/article-utils";

/** Minimal article card shape for Baca Juga and Artikel Terkait. */
export interface BacaJugaItem {
  slug: string;
  title: string;
  publishedAt: string;
  hero: MediaAsset;
  section?: Section;
}

/** Lightweight archive record used for whole-archive relevance ranking. */
export interface RecommendationCandidate extends BacaJugaItem {
  standfirst: string;
  /** First ~1,200 characters of plain body text (for entity/topic context). */
  bodySnippet: string;
  kanal?: string;
  rubrik?: string;
  tags: string[];
  readingMinutes: number;
  authorSlug?: string;
}

export interface ArticleRecommendations {
  top: BacaJugaItem[];
  bottom: BacaJugaItem[];
  related: BacaJugaItem[];
}

export interface BacaJugaSlots {
  /** Insert Position 1 right after this block index (-1 = before first block). */
  topAfterIndex: number;
  /** Insert Position 2 right after this block index (null = no second slot). */
  bottomAfterIndex: number | null;
}

const BACA_JUGA_MAX_PER_POS = 3;
const RELATED_MAX = 3;

const DAY_MS = 86_400_000;
const RECENT_DAYS = 180;
const ARCHIVE_DAYS = 365;

/**
 * Indonesian stopwords and editorial filler words excluded from topical matching.
 * Mirrors Mata Madura Utama's editorial stopword discipline.
 */
const STOPWORDS = new Set([
  "yang", "dari", "untuk", "dengan", "dalam", "pada", "kepada", "terhadap",
  "karena", "setelah", "sebelum", "tahun", "antara", "hingga", "sampai",
  "sudah", "belum", "masih", "tidak", "bukan", "akan", "bagi", "para",
  "secara", "tentang", "menjadi", "jadi", "bersama", "melalui", "agar",
  "supaya", "namun", "tetapi", "serta", "kembali", "mulai", "ingin", "harus",
  "bisa", "dapat", "minta", "meminta", "sebut", "menyebut", "begini",
  "inilah", "berikut", "saat", "soal", "jelang", "usai", "oleh", "juga",
  "lagi", "baru", "hari", "kini", "siapa", "kenapa", "mengapa", "bagaimana",
  "empat", "lima", "puluhan", "ratusan", "ribuan", "sejumlah", "banyak",
  "semua", "lebih", "paling", "sangat", "masuk", "keluar", "dinilai",
  "diduga", "terkait", "sosok", "kisah", "cerita", "kasus", "heboh", "viral",
  "warga", "orang", "pria", "wanita", "perempuan", "anak", "juta", "miliar",
  "ribu", "persen", "ternyata", "akhirnya", "pertama", "kedua", "ketiga",
  "resmi", "hadir", "hadiri", "gelar", "digelar", "bahwa", "atau", "sebagai",
  "adalah", "merupakan", "tersebut", "hanya", "bahkan", "seperti", "ketika",
  "salah", "satu", "beberapa", "seluruh", "lain", "lainnya", "pula", "lalu",
  "kemudian", "sehingga", "meski", "meskipun", "walau", "walaupun",
  "sedangkan", "sementara", "jika", "bila", "apabila", "kalau", "selama",
  "sejak", "terus", "tetap", "perlu", "boleh", "pernah", "telah", "sedang",
  "tengah", "atas", "bawah", "depan", "belakang", "luar", "sini", "sana",
  "situ", "mana", "kapan", "berapa", "dimana", "lewat", "sekitar", "hampir",
  "justru", "memang", "sendiri", "masing", "tiap", "setiap", "sambil",
  "tanpa", "kecuali", "selain", "melainkan", "yakni", "yaitu", "ialah",
  "berbagai", "bagai", "bagaikan", "sebuah", "seorang", "suatu", "punya",
  "milik", "buat", "bikin", "ambil", "beri", "kasih", "lihat", "tahu",
  "kata", "ujar", "ucap", "ungkap", "jelas", "tambah", "lanjut", "nilai",
  "anggap", "harap", "mampu", "bulan", "pekan", "minggu", "waktu", "masa",
  "tempat", "jalan", "cara", "hal", "bagian", "pihak", "kali", "sebab",
  "akibat", "hasil", "proses", "bentuk", "tingkat", "jumlah", "nilai",
  "seperti", "hingga", "maupun", "ataupun", "kembali", "tetapi", "namun",
]);

/**
 * Broad regional terms common across almost all Sumenep articles.
 * Kept at a low damped weight so they never override specific topic/entity signals,
 * while still allowing regional context fallback in a very small archive.
 */
const DAMPED_REGIONAL_TERMS = new Set([
  "sumenep",
  "madura",
  "kabupaten",
  "daerah",
  "jawa",
  "timur",
  "indonesia",
  "mata",
]);

/** Common Indonesian sentence-start words not treated as proper-noun entities. */
const NON_ENTITY_CAP = new Set([
  "Yang", "Dari", "Untuk", "Dengan", "Dalam", "Pada", "Kepada", "Terhadap",
  "Karena", "Setelah", "Sebelum", "Tahun", "Antara", "Hingga", "Sampai",
  "Sudah", "Belum", "Masih", "Tidak", "Bukan", "Akan", "Bagi", "Para",
  "Secara", "Tentang", "Menjadi", "Jadi", "Bersama", "Melalui", "Agar",
  "Supaya", "Namun", "Tetapi", "Serta", "Kembali", "Mulai", "Ingin",
  "Harus", "Bisa", "Dapat", "Saat", "Soal", "Jelang", "Usai", "Oleh",
  "Juga", "Lagi", "Baru", "Hari", "Kini", "Ketika", "Bahwa", "Atau",
  "Sebagai", "Adalah", "Merupakan", "Hanya", "Bahkan", "Seperti", "Salah",
  "Satu", "Dua", "Tiga", "Empat", "Lima", "Banyak", "Semua", "Beberapa",
  "Seluruh", "Sejumlah", "Lain", "Lalu", "Kemudian", "Sehingga", "Meski",
  "Meskipun", "Walau", "Walaupun", "Sedangkan", "Sementara", "Jika",
  "Bila", "Apabila", "Kalau", "Selama", "Sejak", "Terus", "Tetap", "Perlu",
  "Hasil", "Berita", "Artikel", "Catatan", "Laporan", "Foto", "Gambar",
  "Menimbang", "Membaca", "Melihat", "Menakar", "Jelajahi", "Saudaraku",
]);

function normalizeText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u00a0/g, " ");
}

/**
 * Splits raw tags (handling editors who enter comma-separated tags in one item)
 * into clean lowercase normalized tag phrases.
 */
export function normalizeTags(rawTags: readonly string[]): string[] {
  const out = new Set<string>();
  for (const entry of rawTags) {
    for (const part of entry.split(/[,;|]/)) {
      const cleaned = normalizeText(part)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length >= 2) {
        out.add(cleaned);
      }
    }
  }
  return [...out];
}

/**
 * Sequential tokens from text, preserving empty-string gaps at punctuation/stopwords
 * so adjacent bigrams only pair truly adjacent significant words.
 */
export function tokenizeSequence(text: string): string[] {
  const norm = normalizeText(text);
  const rawWords = norm.split(/[^A-Za-z0-9]+/);
  const seq: string[] = [];
  for (const w of rawWords) {
    if (!w) {
      seq.push("");
      continue;
    }
    const lower = w.toLowerCase();
    // Keep uppercase 2-4 letter acronyms (PKB, SKK, UPI, DPRD, KPU, BPRS, RUU)
    const isAcronym = /^[A-Z]{2,5}$/.test(w);
    if (/^\d+$/.test(w)) {
      seq.push("");
      continue;
    }
    if (!isAcronym && lower.length < 4) {
      seq.push("");
      continue;
    }
    if (STOPWORDS.has(lower)) {
      seq.push("");
      continue;
    }
    seq.push(lower);
  }
  return seq;
}

export function extractBigrams(seq: readonly string[]): string[] {
  const out = new Set<string>();
  for (let i = 0; i < seq.length - 1; i++) {
    const a = seq[i];
    const b = seq[i + 1];
    if (!a || !b) continue;
    if (DAMPED_REGIONAL_TERMS.has(a) && DAMPED_REGIONAL_TERMS.has(b)) continue;
    out.add(`${a} ${b}`);
  }
  return [...out];
}

/**
 * Extracts probable named entities (tokoh, wilayah, instansi, peristiwa) from
 * capitalized multi-word phrases and uppercase acronyms in text.
 */
export function extractEntities(text: string): string[] {
  const norm = normalizeText(text);
  const entities = new Set<string>();

  // 1. Uppercase acronyms (2-5 chars), e.g. PKB, DPRD, SKK, UPI, RSUD, KPU, APBD
  for (const m of norm.matchAll(/\b([A-Z]{2,5})\b/g)) {
    const acr = m[1].toLowerCase();
    if (!STOPWORDS.has(acr) && !DAMPED_REGIONAL_TERMS.has(acr)) {
      entities.add(acr);
    }
  }

  // 2. Multi-word capitalized phrases (2-3 words), e.g. "Bupati Fauzi", "Gili Iyang", "SKK Migas", "Herman Dali Kusuma"
  const phraseRe = /\b([A-Z][a-zA-Z]{1,}(?:\s+[A-Z][a-zA-Z]{1,}){1,2})\b/g;
  for (const m of norm.matchAll(phraseRe)) {
    const words = m[1].split(/\s+/);
    // Drop leading generic capitalized sentence-starter words
    while (words.length > 0 && NON_ENTITY_CAP.has(words[0])) {
      words.shift();
    }
    if (words.length >= 2) {
      const lowered = words.map((w) => w.toLowerCase());
      if (lowered.every((w) => STOPWORDS.has(w) || DAMPED_REGIONAL_TERMS.has(w))) {
        continue;
      }
      entities.add(lowered.join(" "));
    }
  }

  return [...entities];
}

/** Extracts internal /artikel/<slug> references already linked inside the article body. */
export function extractLinkedArticleSlugs(blocks: readonly ArticleBlock[]): Set<string> {
  const slugs = new Set<string>();
  const visitInline = (items: readonly Inline[]) => {
    for (const run of items) {
      if ("lineBreak" in run || !run.href) continue;
      const m = run.href.match(/(?:^|\/sumenep)\/artikel\/([a-z0-9-]+)(?:[/?#]|$)/i);
      if (m?.[1]) slugs.add(m[1].toLowerCase());
    }
  };

  for (const b of blocks) {
    if (b.type === "paragraph" || b.type === "heading" || b.type === "quote") {
      visitInline(b.content);
    } else if (b.type === "list") {
      const visitList = (items: typeof b.items) => {
        for (const it of items) {
          visitInline(it.content);
          if (it.children) visitList(it.children);
        }
      };
      visitList(b.items);
    }
  }
  return slugs;
}

interface IndexedCandidate {
  raw: RecommendationCandidate;
  timeMs: number;
  tags: Set<string>;
  tagTokens: Set<string>;
  titleTokens: Set<string>;
  titleBigrams: Set<string>;
  entities: Set<string>;
  contextTokens: Set<string>;
}

function indexCandidate(c: RecommendationCandidate): IndexedCandidate {
  const tags = normalizeTags(c.tags);
  const tagTokens = new Set<string>();
  for (const t of tags) {
    for (const tok of tokenizeSequence(t)) {
      if (tok) tagTokens.add(tok);
    }
  }

  const titleSeq = tokenizeSequence(c.title);
  const titleTokens = new Set(titleSeq.filter(Boolean));
  const titleBigrams = new Set(extractBigrams(titleSeq));

  const contextText = `${c.standfirst} ${c.bodySnippet}`;
  const contextTokens = new Set(tokenizeSequence(contextText).filter(Boolean));

  const entitySource = `${c.title}. ${c.standfirst}. ${c.bodySnippet.slice(0, 600)} ${c.tags.join(", ")}`;
  const entities = new Set(extractEntities(entitySource));

  const parsedMs = Date.parse(c.publishedAt);
  return {
    raw: c,
    timeMs: Number.isFinite(parsedMs) ? parsedMs : 0,
    tags: new Set(tags),
    tagTokens,
    titleTokens,
    titleBigrams,
    entities,
    contextTokens,
  };
}

function termWeight(term: string, df: number, total: number): number {
  const logNorm = Math.log(total + 1);
  const idf = logNorm > 0 ? Math.max(0.08, Math.log((total + 1) / (df + 1)) / logNorm) : 0.5;
  const isDamped = DAMPED_REGIONAL_TERMS.has(term);
  return isDamped ? idf * 0.15 : idf;
}

function toItem(c: RecommendationCandidate): BacaJugaItem {
  return {
    slug: c.slug,
    title: c.title,
    publishedAt: c.publishedAt,
    hero: c.hero,
    ...(c.section ? { section: c.section } : {}),
  };
}

/**
 * Ranks the ENTIRE published Sumenep archive deterministically for a given article,
 * returning up to 3 top Baca Juga, up to 3 bottom Baca Juga (total max 6 unique),
 * and up to 3 additional distinct Related Articles — never self, never duplicated, never random.
 */
export function rankRecommendations(
  current: RecommendationCandidate,
  archive: readonly RecommendationCandidate[],
  opts: {
    excludeSlugs?: ReadonlySet<string>;
    now?: Date;
    maxTop?: number;
    maxBottom?: number;
    maxRelated?: number;
  } = {},
): ArticleRecommendations {
  const maxTop = Math.max(0, Math.min(BACA_JUGA_MAX_PER_POS, opts.maxTop ?? BACA_JUGA_MAX_PER_POS));
  const maxBottom = Math.max(0, Math.min(BACA_JUGA_MAX_PER_POS, opts.maxBottom ?? BACA_JUGA_MAX_PER_POS));
  const maxRelated = Math.max(0, opts.maxRelated ?? RELATED_MAX);
  const want = maxTop + maxBottom + maxRelated;
  if (want === 0 || archive.length === 0) {
    return { top: [], bottom: [], related: [] };
  }

  const nowMs = (opts.now ?? new Date()).getTime();
  const excluded = new Set<string>([current.slug.toLowerCase()]);
  if (opts.excludeSlugs) {
    for (const s of opts.excludeSlugs) excluded.add(s.toLowerCase());
  }

  // Deduplicate archive by slug and index all valid published items (whole archive)
  const bySlug = new Map<string, IndexedCandidate>();
  for (const c of archive) {
    const key = c.slug.toLowerCase();
    if (bySlug.has(key)) continue;
    bySlug.set(key, indexCandidate(c));
  }
  const currentIdx = bySlug.get(current.slug.toLowerCase()) ?? indexCandidate(current);
  if (!bySlug.has(current.slug.toLowerCase())) {
    bySlug.set(current.slug.toLowerCase(), currentIdx);
  }

  const allIndexed = [...bySlug.values()];
  const totalDocs = Math.max(2, allIndexed.length);

  // Document frequency across the entire archive
  const dfTag = new Map<string, number>();
  const dfEntity = new Map<string, number>();
  const dfTitleTok = new Map<string, number>();
  const dfBigram = new Map<string, number>();
  const dfCtxTok = new Map<string, number>();

  const bump = (map: Map<string, number>, set: Set<string>) => {
    for (const k of set) map.set(k, (map.get(k) ?? 0) + 1);
  };
  for (const item of allIndexed) {
    bump(dfTag, item.tags);
    bump(dfEntity, item.entities);
    bump(dfTitleTok, item.titleTokens);
    bump(dfBigram, item.titleBigrams);
    bump(dfCtxTok, item.contextTokens);
  }

  interface Scored {
    item: IndexedCandidate;
    relScore: number;
    lexicalScore: number;
    distinctiveMatches: number;
    substantive: boolean;
    moderate: boolean;
    sameSection: boolean;
    /** 0 = recent (<=180d), 1 = older archive (>365d), 2 = mid-term (181-365d) */
    bucket: 0 | 1 | 2;
  }

  const scored: Scored[] = [];

  for (const cand of allIndexed) {
    const slugLower = cand.raw.slug.toLowerCase();
    if (excluded.has(slugLower)) continue;
    if (!cand.raw.hero?.src) continue;

    let tagExactScore = 0;
    let tagTokenScore = 0;
    let entityScore = 0;
    let bigramScore = 0;
    let titleTokenScore = 0;
    let contextTokenScore = 0;
    let distinctiveMatches = 0;

    // 1. Exact normalized tag overlap
    for (const t of currentIdx.tags) {
      if (!cand.tags.has(t)) continue;
      const w = termWeight(t, dfTag.get(t) ?? 1, totalDocs);
      tagExactScore += 3.2 * w;
      if (!DAMPED_REGIONAL_TERMS.has(t)) distinctiveMatches++;
    }

    // 2. Shared distinctive tokens inside tags (e.g., "Politisi PKB" <-> "Cabup PKB")
    for (const tok of currentIdx.tagTokens) {
      if (!cand.tagTokens.has(tok) && !cand.titleTokens.has(tok)) continue;
      const w = termWeight(tok, dfTitleTok.get(tok) ?? dfCtxTok.get(tok) ?? 1, totalDocs);
      tagTokenScore += 1.4 * w;
      if (!DAMPED_REGIONAL_TERMS.has(tok)) distinctiveMatches++;
    }

    // 3. Shared named entities (tokoh, wilayah, instansi, peristiwa)
    for (const ent of currentIdx.entities) {
      if (!cand.entities.has(ent)) continue;
      const w = termWeight(ent, dfEntity.get(ent) ?? 1, totalDocs);
      entityScore += 2.8 * w;
      if (!DAMPED_REGIONAL_TERMS.has(ent)) distinctiveMatches++;
    }

    // 4. Shared title bigrams
    for (const bg of currentIdx.titleBigrams) {
      if (!cand.titleBigrams.has(bg)) continue;
      const w = termWeight(bg, dfBigram.get(bg) ?? 1, totalDocs);
      bigramScore += 2.6 * w;
      distinctiveMatches++;
    }

    // 5. Shared title tokens
    for (const tok of currentIdx.titleTokens) {
      if (!cand.titleTokens.has(tok)) continue;
      const w = termWeight(tok, dfTitleTok.get(tok) ?? 1, totalDocs);
      titleTokenScore += 1.8 * w;
      if (!DAMPED_REGIONAL_TERMS.has(tok)) distinctiveMatches++;
    }

    // 6. Shared standfirst & opening body context tokens (capped)
    for (const tok of currentIdx.contextTokens) {
      if (!cand.contextTokens.has(tok) && !cand.titleTokens.has(tok)) continue;
      const w = termWeight(tok, dfCtxTok.get(tok) ?? 1, totalDocs);
      contextTokenScore += 0.75 * w;
      if (!DAMPED_REGIONAL_TERMS.has(tok) && w >= 0.3) distinctiveMatches++;
    }
    contextTokenScore = Math.min(3.5, contextTokenScore);

    // 7. Kanal & Rubrik match
    const sameKanal = Boolean(currentIdx.raw.kanal && cand.raw.kanal && currentIdx.raw.kanal === cand.raw.kanal);
    const sameRubrik = Boolean(currentIdx.raw.rubrik && cand.raw.rubrik && currentIdx.raw.rubrik === cand.raw.rubrik);
    const sectionScore = (sameKanal ? 1.6 : 0) + (sameRubrik ? 1.2 : 0);

    const lexicalScore = tagExactScore + tagTokenScore + entityScore + bigramScore + titleTokenScore + contextTokenScore;
    let relScore = lexicalScore + sectionScore;

    // Small editorial depth / same-author tie-breaker ONLY when already relevant
    if (relScore > 0) {
      if (cand.raw.readingMinutes >= 4) relScore += 0.15;
      if (currentIdx.raw.authorSlug && cand.raw.authorSlug && currentIdx.raw.authorSlug === cand.raw.authorSlug) {
        relScore += 0.2;
      }
    }

    // Strictly skip zero-relevance candidates (no shared topic, entity, tag, section, or context)
    if (relScore <= 0) continue;

    const substantive =
      tagExactScore >= 0.6 ||
      entityScore >= 0.6 ||
      bigramScore > 0 ||
      (distinctiveMatches >= 2 && lexicalScore >= 1.2);
    const moderate = !substantive && (sameKanal || sameRubrik || relScore >= 0.5);

    const ageDays = Math.max(0, (nowMs - cand.timeMs) / DAY_MS);
    const bucket: 0 | 1 | 2 = ageDays <= RECENT_DAYS ? 0 : ageDays > ARCHIVE_DAYS ? 1 : 2;

    scored.push({
      item: cand,
      relScore,
      lexicalScore,
      distinctiveMatches,
      substantive,
      moderate,
      sameSection: sameKanal || sameRubrik,
      bucket,
    });
  }

  if (scored.length === 0) {
    return { top: [], bottom: [], related: [] };
  }

  // Deterministic comparator: relevance DESC -> publishedAt DESC -> slug ASC
  const byScoreDesc = (a: Scored, b: Scored) => {
    if (Math.abs(b.relScore - a.relScore) > 1e-6) return b.relScore - a.relScore;
    if (b.item.timeMs !== a.item.timeMs) return b.item.timeMs - a.item.timeMs;
    return a.item.raw.slug.localeCompare(b.item.raw.slug);
  };
  scored.sort(byScoreDesc);

  // Interleave recent relevant + older contextual archive + mid-term relevant
  // (inspired by Mata Madura Utama RC19: older archive articles surface whenever
  // they are substantively relevant and >= 35% of best substantive score).
  let bestSubScore = 0;
  for (const s of scored) {
    if (s.substantive && s.relScore > bestSubScore) bestSubScore = s.relScore;
  }

  const queues: [Scored[], Scored[], Scored[]] = [[], [], []];
  const rest: Scored[] = [];

  for (const s of scored) {
    if (s.bucket === 0 && (s.substantive || s.moderate)) {
      queues[0].push(s);
    } else if (s.substantive && s.relScore >= 0.35 * bestSubScore) {
      queues[s.bucket].push(s);
    } else {
      rest.push(s);
    }
  }

  const ordered: RecommendationCandidate[] = [];
  const pickedSlugs = new Set<string>();
  const pushUnique = (cand: RecommendationCandidate) => {
    const key = cand.slug.toLowerCase();
    if (pickedSlugs.has(key)) return;
    pickedSlugs.add(key);
    ordered.push(cand);
  };

  // Round-robin: recent (0) -> older archive context (1) -> mid-term (2)
  while (ordered.length < want && (queues[0].length > 0 || queues[1].length > 0 || queues[2].length > 0)) {
    for (const b of [0, 1, 2] as const) {
      const next = queues[b].shift();
      if (next && ordered.length < want) {
        pushUnique(next.item.raw);
      }
    }
  }

  // Remaining relevant candidates: substantive -> moderate -> same section (newest first) -> remaining positive score
  const tierSub: Scored[] = [];
  const tierMod: Scored[] = [];
  const tierSec: Scored[] = [];
  const tierWeak: Scored[] = [];

  for (const s of rest) {
    if (s.substantive) tierSub.push(s);
    else if (s.moderate) tierMod.push(s);
    else if (s.sameSection) tierSec.push(s);
    else tierWeak.push(s);
  }
  tierSec.sort((a, b) => b.item.timeMs - a.item.timeMs || a.item.raw.slug.localeCompare(b.item.raw.slug));

  for (const s of [...tierSub, ...tierMod, ...tierSec, ...tierWeak]) {
    if (ordered.length >= want) break;
    pushUnique(s.item.raw);
  }

  // Split deterministically into top (max 3), bottom (max 3), related (max 3) with zero overlap.
  const bacaJugaPool = ordered.slice(0, maxTop + maxBottom);
  let topCount: number;
  if (bacaJugaPool.length >= maxTop + 1) {
    topCount = maxTop;
  } else if (bacaJugaPool.length === 3 && maxBottom > 0) {
    topCount = Math.min(2, maxTop);
  } else if (bacaJugaPool.length === 2 && maxBottom > 0) {
    topCount = Math.min(1, maxTop);
  } else {
    topCount = Math.min(bacaJugaPool.length, maxTop);
  }

  const top = bacaJugaPool.slice(0, topCount).map(toItem);
  const bottom = bacaJugaPool.slice(topCount, topCount + maxBottom).map(toItem);
  const related = ordered.slice(top.length + bottom.length, top.length + bottom.length + maxRelated).map(toItem);

  return { top, bottom, related };
}

const AVOID_BEFORE_BLOCK = new Set<ArticleBlock["type"]>([
  "quote",
  "list",
  "pullQuote",
  "callout",
  "factBox",
  "divider",
]);

function paragraphEndsWithColon(block: ArticleBlock): boolean {
  if (block.type !== "paragraph") return false;
  return /:\s*$/.test(inlineText(block.content).trim());
}

/**
 * Computes natural insertion indices inside `ArticleBody` blocks for the two Baca Juga positions:
 * - Position 1 (atas): upper part of article body (after paragraph 3 or 4 on normal/long articles).
 * - Position 2 (bawah): lower part of article body (~72% down paragraphs on long articles,
 *   or at the bottom of the body on short articles).
 */
export function resolveBacaJugaSlots(
  blocks: readonly ArticleBlock[],
  hasTop: boolean,
  hasBottom: boolean,
): BacaJugaSlots {
  if (!hasTop && !hasBottom) {
    return { topAfterIndex: -2, bottomAfterIndex: null };
  }

  const pIndices: number[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "paragraph" && inlineText(b.content).trim().length > 0) {
      pIndices.push(i);
    }
  }

  const n = pIndices.length;

  // Position 1 (upper body)
  let topAfterIndex = -1;
  let topParaNumber = 0; // 1-based paragraph index

  if (n >= 5) {
    let best: { idx: number; k: number; score: number } | null = null;
    for (const k of [3, 4]) {
      const bi = pIndices[k - 1];
      if (paragraphEndsWithColon(blocks[bi])) continue;
      const next = blocks[bi + 1];
      if (next && AVOID_BEFORE_BLOCK.has(next.type)) continue;
      const score = (next?.type === "heading" ? 2 : 0) + (k === 3 ? 1 : 0);
      if (!best || score > best.score) {
        best = { idx: bi, k, score };
      }
    }
    if (best) {
      topAfterIndex = best.idx;
      topParaNumber = best.k;
    } else {
      topAfterIndex = pIndices[2]; // fallback after paragraph 3
      topParaNumber = 3;
    }
  } else if (n >= 2) {
    const k = Math.max(1, Math.floor(n / 2));
    topAfterIndex = pIndices[k - 1];
    topParaNumber = k;
  } else if (blocks.length > 0) {
    topAfterIndex = blocks.length - 1;
    topParaNumber = n;
  } else {
    topAfterIndex = -1;
  }

  // Position 2 (lower body)
  let bottomAfterIndex: number | null = null;
  if (hasBottom) {
    if (n >= 7) {
      const minK = topParaNumber + 3;
      const maxK = n - 1; // keep at least 1 paragraph after Position 2
      if (minK <= maxK) {
        const targetK = Math.max(minK, Math.min(maxK, Math.round(n * 0.72)));
        let best: { idx: number; score: number } | null = null;
        for (let k = minK; k <= maxK; k++) {
          const bi = pIndices[k - 1];
          if (paragraphEndsWithColon(blocks[bi])) continue;
          const next = blocks[bi + 1];
          if (next && AVOID_BEFORE_BLOCK.has(next.type)) continue;
          const score = (next?.type === "heading" ? 2 : 0) - Math.abs(k - targetK);
          if (!best || score > best.score) {
            best = { idx: bi, score };
          }
        }
        bottomAfterIndex = best ? best.idx : pIndices[targetK - 1];
      } else {
        bottomAfterIndex = blocks.length - 1;
      }
    } else if (blocks.length > 0) {
      bottomAfterIndex = blocks.length - 1;
    } else {
      bottomAfterIndex = -1;
    }

    // Never place Position 2 at the exact same block index as Position 1 when body has >1 block
    if (bottomAfterIndex === topAfterIndex && blocks.length > 1) {
      bottomAfterIndex = blocks.length - 1;
    }
  }

  return {
    topAfterIndex: hasTop ? topAfterIndex : -2,
    bottomAfterIndex,
  };
}
