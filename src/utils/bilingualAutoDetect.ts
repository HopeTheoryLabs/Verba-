import type { SpeakerSide } from './interpreterState.ts';
import {
  translateOfflineWithPacks,
  type OfflineLanguagePack,
  type OfflineTranslationMatch,
} from './offlinePacks.ts';

const SCRIPT_PATTERNS: Record<string, RegExp> = {
  ja: /[\u3040-\u309F\u30A0-\u30FF]/g,
  zh: /[\u4E00-\u9FFF]/g,
  ko: /[\uAC00-\uD7AF\u1100-\u11FF]/g,
  bn: /[\u0980-\u09FF]/g,
  hi: /[\u0900-\u097F]/g,
  ar: /[\u0600-\u06FF]/g,
  th: /[\u0E00-\u0E7F]/g,
  ru: /[\u0400-\u04FF]/g,
  el: /[\u0370-\u03FF]/g,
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
  pl: ['proszę', 'dziękuję', 'gdzie', 'jak', 'jest', 'mam', 'potrzebuję', 'czy', 'mogę', 'dzień', 'dobry'],
};

const LATIN_DIACRITICS: Record<string, RegExp> = {
  es: /[ñáéíóúü¿¡]/gi,
  fr: /[éèêëàâçîïôùûüœ]/gi,
  de: /[äöüß]/gi,
  it: /[àèéìòù]/gi,
  pt: /[ãõçáéíóúâêô]/gi,
  tr: /[çğıöşü]/gi,
  vi: /[ăâđêôơư]/gi,
  pl: /[ąćęłńóśźż]/gi,
};

function normalizeLangCode(code: string): string {
  return code.trim().toLowerCase().split('-')[0] ?? '';
}

function scoreLanguageMatch(text: string, langCode: string): number {
  const code = normalizeLangCode(langCode);
  const clean = text.trim();
  if (!clean) return 0;

  const jaPattern = SCRIPT_PATTERNS.ja;
  const zhPattern = SCRIPT_PATTERNS.zh;

  if (code === 'ja' && jaPattern && zhPattern) {
    const kana = (clean.match(jaPattern) ?? []).length;
    const kanji = (clean.match(zhPattern) ?? []).length;
    if (kana > 0) return 10 + kana * 2 + kanji;
    if (kanji > 0) return 4 + kanji;
    return 0;
  }

  const scriptRe = SCRIPT_PATTERNS[code];
  if (scriptRe) {
    const matches = (clean.match(scriptRe) ?? []).length;
    if (matches > 0) {
      if (code === 'zh' && jaPattern && (clean.match(jaPattern) ?? []).length > 0) {
        return 1;
      }
      return 10 + matches * 2;
    }
    return 0;
  }

  const latinLetters = (clean.match(/[a-zA-Z\u00C0-\u024F]/g) ?? []).length;
  if (latinLetters === 0) return 0;

  let score = 0.5;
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
 * Hands-free offline auto-detection translator operating over downloaded packs.
 */
export function translateOfflineAutoDetect(params: {
  text: string;
  langA: string;
  langB: string;
  packsByCode: Record<string, OfflineLanguagePack>;
}): {
  speaker: SpeakerSide;
  sourceLang: string;
  targetLang: string;
  match: OfflineTranslationMatch;
} | null {
  const clean = params.text.trim();
  if (!clean) return null;

  const matchAtoB = translateOfflineWithPacks({
    text: clean,
    sourceLang: params.langA,
    targetLang: params.langB,
    packsByCode: params.packsByCode,
  });

  const matchBtoA = translateOfflineWithPacks({
    text: clean,
    sourceLang: params.langB,
    targetLang: params.langA,
    packsByCode: params.packsByCode,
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
