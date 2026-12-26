import { getLanguageByCode } from './languages.ts';

export type OfflinePackCategory =
  | 'medical'
  | 'emergency'
  | 'transit'
  | 'dining'
  | 'hotel'
  | 'business';

export interface OfflinePhraseEntry {
  id: string;
  category: OfflinePackCategory;
  english: string;
  translated: string;
  pronunciation: string;
  keywords: string[];
  note: string;
}

export interface OfflineLanguagePack {
  langCode: string;
  version: string;
  regionLabel: string;
  entries: OfflinePhraseEntry[];
}

export interface OfflinePackManifestItem {
  langCode: string;
  version: string;
  regionLabel: string;
  phraseCount: number;
  bytes: number;
  url: string;
}

export interface OfflinePackManifest {
  schemaVersion: number;
  updatedAt: string;
  packs: OfflinePackManifestItem[];
}

export interface OfflineTranslationMatch {
  translatedText: string;
  pronunciation: string;
  matchedSource: string;
  category: OfflinePackCategory;
  note: string;
  confidence: number;
  usedPackCodes: string[];
}

export const OFFLINE_PACK_STORAGE_KEY = 'verba_offline_packs_v2';
export const OFFLINE_MODE_STORAGE_KEY = 'verba_offline_mode_v1';

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function calculatePackBytes(pack: OfflineLanguagePack): number {
  return new TextEncoder().encode(JSON.stringify(pack)).byteLength;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:()'"’“”؟。、！？।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  const normalized = normalizeForMatch(text);
  if (!normalized) return [];
  return normalized.split(' ').filter((w) => w.length >= 2);
}

export function scoreEntryMatch(
  queryText: string,
  candidateText: string,
  keywords: string[],
): number {
  const qNorm = normalizeForMatch(queryText);
  const cNorm = normalizeForMatch(candidateText);
  if (!qNorm) return 0;
  if (qNorm === cNorm) return 1;
  if (cNorm.includes(qNorm) || qNorm.includes(cNorm)) return 0.88;

  const qTokens = tokenize(qNorm);
  if (qTokens.length === 0) return 0;

  const cTokenSet = new Set([...tokenize(cNorm), ...keywords.map((k) => k.toLowerCase())]);
  let hits = 0;
  for (const token of qTokens) {
    if (cTokenSet.has(token)) {
      hits += 1;
    } else {
      for (const kw of keywords) {
        const kwLower = kw.toLowerCase();
        if (kwLower.includes(token) || token.includes(kwLower)) {
          hits += 0.85;
          break;
        }
      }
    }
  }
  const precision = hits / qTokens.length;
  const keywordHits = keywords.filter((kw) => qNorm.includes(kw.toLowerCase())).length;
  const bonus = Math.min(0.35, keywordHits * 0.2);
  return Math.min(0.95, precision * 0.75 + bonus);
}

export function translateOfflineWithPacks(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
  packsByCode: Record<string, OfflineLanguagePack>;
}): OfflineTranslationMatch | null {
  const clean = params.text.trim();
  if (!clean) return null;

  const src = params.sourceLang.trim().toLowerCase().split('-')[0] ?? '';
  const tgt = params.targetLang.trim().toLowerCase().split('-')[0] ?? '';
  if (!src || !tgt) return null;

  if (src === tgt) {
    return {
      translatedText: clean,
      pronunciation: '',
      matchedSource: clean,
      category: 'transit',
      note: 'Source and target language are identical.',
      confidence: 1,
      usedPackCodes: [],
    };
  }

  // Case 1: English -> Downloaded target pack
  if (src === 'en') {
    const pack = params.packsByCode[tgt];
    if (!pack) return null;
    let best: { entry: OfflinePhraseEntry; score: number } | null = null;
    for (const entry of pack.entries) {
      const score = scoreEntryMatch(clean, entry.english, entry.keywords);
      if (score >= 0.32 && (!best || score > best.score)) {
        best = { entry, score };
      }
    }
    if (!best) return null;
    return {
      translatedText: best.entry.translated,
      pronunciation: best.entry.pronunciation,
      matchedSource: best.entry.english,
      category: best.entry.category,
      note: best.entry.note,
      confidence: Number(best.score.toFixed(2)),
      usedPackCodes: [tgt],
    };
  }

  // Case 2: Downloaded source pack -> English
  if (tgt === 'en') {
    const pack = params.packsByCode[src];
    if (!pack) return null;
    let best: { entry: OfflinePhraseEntry; score: number } | null = null;
    for (const entry of pack.entries) {
      const sTranslated = scoreEntryMatch(clean, entry.translated, []);
      const sPron = scoreEntryMatch(clean, entry.pronunciation, []);
      const score = Math.max(sTranslated, sPron);
      if (score >= 0.32 && (!best || score > best.score)) {
        best = { entry, score };
      }
    }
    if (!best) return null;
    return {
      translatedText: best.entry.english,
      pronunciation: '',
      matchedSource: best.entry.translated,
      category: best.entry.category,
      note: best.entry.note,
      confidence: Number(best.score.toFixed(2)),
      usedPackCodes: [src],
    };
  }

  // Case 3: Pivot Lang A -> English -> Lang B when both packs are downloaded
  const srcPack = params.packsByCode[src];
  const tgtPack = params.packsByCode[tgt];
  if (!srcPack || !tgtPack) return null;

  let bestSrc: { entry: OfflinePhraseEntry; score: number } | null = null;
  for (const entry of srcPack.entries) {
    const score = Math.max(
      scoreEntryMatch(clean, entry.translated, []),
      scoreEntryMatch(clean, entry.pronunciation, []),
    );
    if (score >= 0.32 && (!bestSrc || score > bestSrc.score)) {
      bestSrc = { entry, score };
    }
  }
  if (!bestSrc) return null;

  const pivotMatch = tgtPack.entries.find((e) => e.english === bestSrc.entry.english);
  if (!pivotMatch) return null;

  return {
    translatedText: pivotMatch.translated,
    pronunciation: pivotMatch.pronunciation,
    matchedSource: bestSrc.entry.translated,
    category: pivotMatch.category,
    note: pivotMatch.note,
    confidence: Number(bestSrc.score.toFixed(2)),
    usedPackCodes: [src, tgt],
  };
}

export function getDownloadedPackEntries(
  packsByCode: Record<string, OfflineLanguagePack>,
  category: OfflinePackCategory | 'all',
  searchQuery: string,
): Array<OfflinePhraseEntry & { langCode: string; langName: string; nativeName: string }> {
  const q = searchQuery.trim().toLowerCase();
  const rows: Array<
    OfflinePhraseEntry & { langCode: string; langName: string; nativeName: string }
  > = [];

  for (const pack of Object.values(packsByCode)) {
    const info = getLanguageByCode(pack.langCode);
    for (const entry of pack.entries) {
      if (category !== 'all' && entry.category !== category) continue;
      if (
        q &&
        !entry.english.toLowerCase().includes(q) &&
        !entry.translated.toLowerCase().includes(q) &&
        !entry.pronunciation.toLowerCase().includes(q) &&
        !entry.keywords.some((k) => k.toLowerCase().includes(q))
      ) {
        continue;
      }
      rows.push({
        ...entry,
        langCode: pack.langCode,
        langName: info.name,
        nativeName: info.nativeName,
      });
    }
  }
  return rows;
}
