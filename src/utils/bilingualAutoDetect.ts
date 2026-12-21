import type { SpeakerSide } from './interpreterState';
import { translateOffline, type OfflineTranslationMatch } from './offlinePacks';

export interface BrandContextPayload {
  companyName?: string;
  voiceTone?: string;
  keyTerms?: string[];
}

export interface SanitizedBrandContext {
  companyName: string;
  voiceTone: string;
  keyTerms: string[];
}

/**
 * Strictly sanitizes Company Brain brand metadata before injecting into server-locked prompts.
 */
export function sanitizeBrandContext(raw: unknown): SanitizedBrandContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const companyName =
    typeof candidate.companyName === 'string'
      ? candidate.companyName.replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
  const voiceTone =
    typeof candidate.voiceTone === 'string'
      ? candidate.voiceTone.replace(/\s+/g, ' ').trim().slice(0, 200)
      : '';
  const seen = new Set<string>();
  const keyTerms: string[] = [];

  if (Array.isArray(candidate.keyTerms)) {
    for (const item of candidate.keyTerms) {
      if (typeof item !== 'string') continue;
      const clean = item.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!clean) continue;
      const dedupeKey = clean.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      keyTerms.push(clean);
      if (keyTerms.length >= 15) break;
    }
  }

  if (!companyName && !voiceTone && keyTerms.length === 0) {
    return null;
  }

  return { companyName, voiceTone, keyTerms };
}

/**
 * Formats a concise, server-locked brand guidance block from sanitized Company Brain metadata.
 */
export function buildBrandVoiceInstruction(brand: SanitizedBrandContext | null): string {
  if (!brand) return '';
  const parts: string[] = [];
  if (brand.companyName) {
    parts.push(`Organization context: ${brand.companyName}.`);
  }
  if (brand.voiceTone) {
    parts.push(`Maintain this brand communication tone: ${brand.voiceTone}`);
  }
  if (brand.keyTerms.length > 0) {
    parts.push(
      `Preserve these exact company/product terms accurately (do not mistranslate them): ${brand.keyTerms.join(', ')}.`,
    );
  }
  return parts.join(' ');
}

const SCRIPT_PATTERNS: Record<string, RegExp> = {
  ja: /[\u3040-\u309F\u30A0-\u30FF]/g, // Hiragana & Katakana
  zh: /[\u4E00-\u9FFF]/g, // Han / Kanji
  ko: /[\uAC00-\uD7AF\u1100-\u11FF]/g, // Hangul
  bn: /[\u0980-\u09FF]/g, // Bengali
  hi: /[\u0900-\u097F]/g, // Devanagari
  ar: /[\u0600-\u06FF]/g, // Arabic
  th: /[\u0E00-\u0E7F]/g, // Thai
  ru: /[\u0400-\u04FF]/g, // Cyrillic
  el: /[\u0370-\u03FF]/g, // Greek
};

const LATIN_STOPWORDS: Record<string, string[]> = {
  en: ['the', 'is', 'are', 'please', 'thank', 'thanks', 'where', 'how', 'can', 'could', 'need', 'have', 'this', 'that', 'with', 'for', 'my', 'our', 'we', 'you', 'meeting', 'train', 'airport', 'hotel', 'would', 'like'],
  es: ['el', 'la', 'los', 'las', 'por', 'favor', 'gracias', 'donde', 'dónde', 'como', 'cómo', 'necesito', 'tengo', 'para', 'con', 'una', 'esta', 'este', 'puede', 'puedo', 'hola', 'buenos', 'buenas', 'señor', 'estación'],
  fr: ['le', 'la', 'les', 'des', 'est', 'sont', 'merci', 'bonjour', 'bonsoir', 'pour', 'avec', 'dans', 'une', 'vous', 'nous', 'je', 'suis', 'besoin', 'où', 'pouvez', 'puis', 'table', 'gare', 'hôtel'],
  de: ['der', 'die', 'das', 'und', 'ist', 'sind', 'bitte', 'danke', 'wo', 'wie', 'ich', 'wir', 'sie', 'brauche', 'habe', 'ein', 'eine', 'einen', 'für', 'mit', 'zum', 'zur', 'können', 'hallo', 'guten'],
  it: ['il', 'lo', 'la', 'gli', 'per', 'favore', 'grazie', 'dove', 'come', 'ho', 'bisogno', 'sono', 'siamo', 'con', 'una', 'questo', 'questa', 'posso', 'può', 'ciao', 'buongiorno', 'stazione', 'tavolo'],
  pt: ['o', 'os', 'as', 'por', 'favor', 'obrigado', 'obrigada', 'onde', 'como', 'preciso', 'tenho', 'para', 'com', 'uma', 'você', 'nós', 'olá', 'bom', 'dia', 'estação'],
  nl: ['de', 'het', 'een', 'en', 'is', 'zijn', 'alstublieft', 'dank', 'waar', 'hoe', 'ik', 'wij', 'heb', 'voor', 'met'],
  tr: ['ve', 'bir', 'bu', 'için', 'lütfen', 'teşekkür', 'nerede', 'nasıl', 'var', 'merhaba', 'ben'],
  vi: ['tôi', 'bạn', 'của', 'và', 'không', 'có', 'xin', 'chào', 'cảm', 'ơn', 'ở', 'đâu'],
  id: ['dan', 'yang', 'di', 'ke', 'dari', 'ini', 'itu', 'saya', 'kami', 'tolong', 'terima', 'kasih', 'dimana'],
};

const LATIN_DIACRITICS: Record<string, RegExp> = {
  es: /[ñáéíóúü¿¡]/gi,
  fr: /[éèêëàâçîïôùûüœ]/gi,
  de: /[äöüß]/gi,
  it: /[àèéìòù]/gi,
  pt: /[ãõçáéíóúâêô]/gi,
  tr: /[çğıöşü]/gi,
  vi: /[ăâđêôơư]/gi,
};

function normalizeLangCode(code: string): string {
  return code.trim().toLowerCase().split('-')[0];
}

function scoreLanguageMatch(text: string, langCode: string): number {
  const code = normalizeLangCode(langCode);
  const clean = text.trim();
  if (!clean) return 0;

  // 1. Direct non-Latin script detection (highest confidence)
  if (code === 'ja') {
    const kana = (clean.match(SCRIPT_PATTERNS.ja) ?? []).length;
    const kanji = (clean.match(SCRIPT_PATTERNS.zh) ?? []).length;
    if (kana > 0) return 10 + kana * 2 + kanji;
    if (kanji > 0) return 4 + kanji;
    return 0;
  }

  if (SCRIPT_PATTERNS[code]) {
    const matches = (clean.match(SCRIPT_PATTERNS[code]) ?? []).length;
    if (matches > 0) {
      // Penalize Chinese slightly if Hiragana/Katakana are also present (Japanese text with kanji)
      if (code === 'zh' && (clean.match(SCRIPT_PATTERNS.ja) ?? []).length > 0) {
        return 1;
      }
      return 10 + matches * 2;
    }
    return 0;
  }

  // 2. Latin-script language scoring via diacritics + high-frequency stopwords
  const latinLetters = (clean.match(/[a-zA-Z\u00C0-\u024F]/g) ?? []).length;
  if (latinLetters === 0) return 0;

  let score = 0.5; // Baseline for being Latin script
  const diacriticRe = LATIN_DIACRITICS[code];
  if (diacriticRe) {
    const dMatches = (clean.match(diacriticRe) ?? []).length;
    score += dMatches * 2.5;
  }

  const words = clean
    .toLowerCase()
    .replace(/[.,!?;:()'"’“”¿¡]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const stopwords = LATIN_STOPWORDS[code];
  if (stopwords && words.length > 0) {
    const stopSet = new Set(stopwords);
    let hits = 0;
    for (const w of words) {
      if (stopSet.has(w)) hits += 1;
    }
    score += hits * 2;
  }

  return score;
}

/**
 * Classifies which speaker side ('a' or 'b') spoke a transcript during hands-free bilingual sessions.
 * Uses Unicode script detection first, then diacritic & stopword heuristics for Latin-script pairs.
 */
export function detectSpeakerSideFromTranscript(
  text: string,
  langA: string,
  langB: string,
  fallback: SpeakerSide = 'a',
): SpeakerSide {
  const clean = text.trim();
  if (!clean) return fallback;

  const codeA = normalizeLangCode(langA);
  const codeB = normalizeLangCode(langB);
  if (codeA === codeB) return fallback;

  const scoreA = scoreLanguageMatch(clean, codeA);
  const scoreB = scoreLanguageMatch(clean, codeB);

  if (scoreA === scoreB) return fallback;
  return scoreA > scoreB ? 'a' : 'b';
}

/**
 * Hands-free offline auto-detection translator: detects whether the input belongs to langA or langB
 * (checking both script heuristics and bidirectional downloaded pack match confidence) and returns
 * the matched translation plus the detected speaker side and direction.
 */
export function translateOfflineAutoDetect(params: {
  text: string;
  langA: string;
  langB: string;
  downloadedCodes: string[];
}): {
  speaker: SpeakerSide;
  sourceLang: string;
  targetLang: string;
  match: OfflineTranslationMatch;
} | null {
  const clean = params.text.trim();
  if (!clean) return null;

  const matchAtoB = translateOffline({
    text: clean,
    sourceLang: params.langA,
    targetLang: params.langB,
    downloadedCodes: params.downloadedCodes,
  });

  const matchBtoA = translateOffline({
    text: clean,
    sourceLang: params.langB,
    targetLang: params.langA,
    downloadedCodes: params.downloadedCodes,
  });

  if (matchAtoB && !matchBtoA) {
    return {
      speaker: 'a',
      sourceLang: params.langA,
      targetLang: params.langB,
      match: matchAtoB,
    };
  }

  if (matchBtoA && !matchAtoB) {
    return {
      speaker: 'b',
      sourceLang: params.langB,
      targetLang: params.langA,
      match: matchBtoA,
    };
  }

  if (matchAtoB && matchBtoA) {
    if (Math.abs(matchAtoB.confidence - matchBtoA.confidence) >= 0.08) {
      return matchAtoB.confidence > matchBtoA.confidence
        ? { speaker: 'a', sourceLang: params.langA, targetLang: params.langB, match: matchAtoB }
        : { speaker: 'b', sourceLang: params.langB, targetLang: params.langA, match: matchBtoA };
    }
    const guessed = detectSpeakerSideFromTranscript(clean, params.langA, params.langB, 'a');
    return guessed === 'a'
      ? { speaker: 'a', sourceLang: params.langA, targetLang: params.langB, match: matchAtoB }
      : { speaker: 'b', sourceLang: params.langB, targetLang: params.langA, match: matchBtoA };
  }

  return null;
}
