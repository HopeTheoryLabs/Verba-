export interface TravelLanguage {
  code: string;
  bcp47: string;
  name: string;
  nativeName: string;
  regionHint: string;
  sampleGreeting: string;
}

export type VoicePreset = 'mirror' | 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type ConversationTone = 'polite' | 'casual';
export type PlaybackRate = 1 | 0.8;

export const TONE_STORAGE_KEY = 'verba_conversation_tone_v1';
export const PLAYBACK_RATE_STORAGE_KEY = 'verba_playback_rate_v1';

export function sanitizeConversationTone(value: unknown): ConversationTone {
  return value === 'casual' ? 'casual' : 'polite';
}

export function sanitizePlaybackRate(value: unknown): PlaybackRate {
  return value === 0.8 || value === '0.8' ? 0.8 : 1;
}

const NON_LATIN_LANG_CODES = new Set(['bn', 'ar', 'ja', 'zh', 'ko', 'hi', 'th', 'el']);

/** True when a language or phrase uses a non-Latin script that benefits from phonetic guidance. */
export function usesNonLatinScript(langCode: string, text?: string): boolean {
  const base = langCode.trim().toLowerCase().split('-')[0];
  if (NON_LATIN_LANG_CODES.has(base)) return true;
  if (!text) return false;
  return /\p{Script=Greek}|\p{Script=Arabic}|\p{Script=Devanagari}|\p{Script=Bengali}|\p{Script=Thai}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}|\p{Script=Hangul}/u.test(
    text,
  );
}

export interface VoiceOption {
  id: VoicePreset;
  label: string;
  detail: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'mirror',
    label: 'Match Tone (Kore)',
    detail: 'Adapts speaking pace and tone naturally (uses Kore voice in hands-free mode)',
  },
  { id: 'Kore', label: 'Kore', detail: 'Clear, balanced studio voice' },
  { id: 'Zephyr', label: 'Zephyr', detail: 'Warm, approachable cadence' },
  { id: 'Puck', label: 'Puck', detail: 'Crisp, upbeat phrasing' },
  { id: 'Charon', label: 'Charon', detail: 'Calm, low-register delivery' },
  { id: 'Fenrir', label: 'Fenrir', detail: 'Steady, articulated tone' },
];

export function sanitizeVoicePreset(value: unknown): VoicePreset {
  return VOICE_OPTIONS.find((option) => option.id === value)?.id ?? 'mirror';
}

export const TRAVEL_LANGUAGES: TravelLanguage[] = [
  { code: 'en', bcp47: 'en-US', name: 'English', nativeName: 'English', regionHint: 'Global', sampleGreeting: 'Excuse me, could you help me?' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', regionHint: 'Japan', sampleGreeting: 'すみません、助けていただけますか？' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', regionHint: 'Spain & LatAm', sampleGreeting: 'Disculpe, ¿podría ayudarme?' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', regionHint: 'France & Canada', sampleGreeting: 'Excusez-moi, pourriez-vous m’aider ?' },
  { code: 'zh', bcp47: 'zh-CN', name: 'Mandarin', nativeName: '中文', regionHint: 'China & Taiwan', sampleGreeting: '请问，您能帮我一下吗？' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어', regionHint: 'South Korea', sampleGreeting: '실례합니다, 좀 도와주시겠어요?' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', regionHint: 'DACH', sampleGreeting: 'Entschuldigung, könnten Sie mir helfen?' },
  { code: 'it', bcp47: 'it-IT', name: 'Italian', nativeName: 'Italiano', regionHint: 'Italy', sampleGreeting: 'Mi scusi, potrebbe aiutarmi?' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português', regionHint: 'Brazil & Portugal', sampleGreeting: 'Com licença, pode me ajudar?' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', regionHint: 'MENA', sampleGreeting: 'عذرًا، هل يمكنك مساعدتي؟' },
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', regionHint: 'India', sampleGreeting: 'माफ़ कीजिए, क्या आप मेरी मदद कर सकते हैं?' },
  { code: 'bn', bcp47: 'bn-BD', name: 'Bengali', nativeName: 'বাংলা', regionHint: 'Bangladesh & West Bengal', sampleGreeting: 'মাফ করবেন, আপনি কি আমাকে একটু সাহায্য করতে পারেন?' },
  { code: 'th', bcp47: 'th-TH', name: 'Thai', nativeName: 'ไทย', regionHint: 'Thailand', sampleGreeting: 'ขอโทษครับ ช่วยผมหน่อยได้ไหมครับ' },
  { code: 'vi', bcp47: 'vi-VN', name: 'Vietnamese', nativeName: 'Tiếng Việt', regionHint: 'Vietnam', sampleGreeting: 'Xin lỗi, bạn có thể giúp tôi không?' },
  { code: 'tr', bcp47: 'tr-TR', name: 'Turkish', nativeName: 'Türkçe', regionHint: 'Türkiye', sampleGreeting: 'Afedersiniz, bana yardım edebilir misiniz?' },
  { code: 'nl', bcp47: 'nl-NL', name: 'Dutch', nativeName: 'Nederlands', regionHint: 'Netherlands', sampleGreeting: 'Pardon, kunt u mij helpen?' },
  { code: 'el', bcp47: 'el-GR', name: 'Greek', nativeName: 'Ελληνικά', regionHint: 'Greece', sampleGreeting: 'Με συγχωρείτε, μπορείτε να με βοηθήσετε;' },
  { code: 'id', bcp47: 'id-ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia', regionHint: 'Indonesia', sampleGreeting: 'Permisi, bisakah Anda membantu saya?' },
  { code: 'pl', bcp47: 'pl-PL', name: 'Polish', nativeName: 'Polski', regionHint: 'Poland', sampleGreeting: 'Przepraszam, czy może mi pan pomóc?' },
];

export function getLanguageByCode(code: string): TravelLanguage {
  const normalized = code.trim().toLowerCase().split('-')[0];
  return (
    TRAVEL_LANGUAGES.find((lang) => lang.code === normalized) ??
    TRAVEL_LANGUAGES[0]
  );
}

/** "Bengali (বাংলা)", but plain "English" when both names are the same. */
export function languageLabel(language: TravelLanguage): string {
  return language.name === language.nativeName
    ? language.name
    : `${language.name} (${language.nativeName})`;
}

export function isSupportedLanguageCode(code: string): boolean {
  const normalized = code.trim().toLowerCase().split('-')[0];
  return TRAVEL_LANGUAGES.some((lang) => lang.code === normalized);
}

const REGION_TO_LANGUAGE: Record<string, string> = {
  BD: 'bn',
  JP: 'ja',
  KR: 'ko',
  CN: 'zh',
  TW: 'zh',
  HK: 'zh',
  MO: 'zh',
  IN: 'hi',
  TH: 'th',
  VN: 'vi',
  TR: 'tr',
  FR: 'fr',
  DE: 'de',
  AT: 'de',
  IT: 'it',
  ES: 'es',
  MX: 'es',
  AR: 'es',
  CO: 'es',
  CL: 'es',
  PE: 'es',
  VE: 'es',
  EC: 'es',
  UY: 'es',
  BO: 'es',
  PY: 'es',
  GT: 'es',
  CR: 'es',
  DO: 'es',
  PA: 'es',
  CU: 'es',
  BR: 'pt',
  PT: 'pt',
  SA: 'ar',
  AE: 'ar',
  EG: 'ar',
  QA: 'ar',
  KW: 'ar',
  BH: 'ar',
  OM: 'ar',
  JO: 'ar',
  LB: 'ar',
  IQ: 'ar',
  MA: 'ar',
  DZ: 'ar',
  TN: 'ar',
  NL: 'nl',
  GR: 'el',
  ID: 'id',
  PL: 'pl',
};

const TIMEZONE_TO_LANGUAGE: Record<string, string> = {
  'Asia/Dhaka': 'bn',
  'Asia/Dacca': 'bn',
  'Asia/Tokyo': 'ja',
  'Asia/Seoul': 'ko',
  'Asia/Shanghai': 'zh',
  'Asia/Chongqing': 'zh',
  'Asia/Harbin': 'zh',
  'Asia/Urumqi': 'zh',
  'Asia/Taipei': 'zh',
  'Asia/Hong_Kong': 'zh',
  'Asia/Macau': 'zh',
  'Asia/Kolkata': 'hi',
  'Asia/Calcutta': 'hi',
  'Asia/Bangkok': 'th',
  'Asia/Ho_Chi_Minh': 'vi',
  'Asia/Saigon': 'vi',
  'Europe/Istanbul': 'tr',
  'Asia/Istanbul': 'tr',
  'Europe/Paris': 'fr',
  'Europe/Berlin': 'de',
  'Europe/Vienna': 'de',
  'Europe/Busingen': 'de',
  'Europe/Rome': 'it',
  'Europe/Madrid': 'es',
  'Atlantic/Canary': 'es',
  'America/Mexico_City': 'es',
  'America/Bogota': 'es',
  'America/Lima': 'es',
  'America/Argentina/Buenos_Aires': 'es',
  'America/Santiago': 'es',
  'America/Caracas': 'es',
  'America/Guayaquil': 'es',
  'America/Montevideo': 'es',
  'America/Guatemala': 'es',
  'America/Costa_Rica': 'es',
  'America/Havana': 'es',
  'America/Panama': 'es',
  'America/Santo_Domingo': 'es',
  'America/La_Paz': 'es',
  'America/Asuncion': 'es',
  'America/Sao_Paulo': 'pt',
  'America/Fortaleza': 'pt',
  'America/Recife': 'pt',
  'America/Bahia': 'pt',
  'America/Manaus': 'pt',
  'America/Belem': 'pt',
  'Europe/Lisbon': 'pt',
  'Atlantic/Azores': 'pt',
  'Atlantic/Madeira': 'pt',
  'Asia/Riyadh': 'ar',
  'Asia/Dubai': 'ar',
  'Africa/Cairo': 'ar',
  'Asia/Qatar': 'ar',
  'Asia/Kuwait': 'ar',
  'Asia/Bahrain': 'ar',
  'Asia/Muscat': 'ar',
  'Asia/Amman': 'ar',
  'Asia/Beirut': 'ar',
  'Asia/Baghdad': 'ar',
  'Africa/Casablanca': 'ar',
  'Africa/Algiers': 'ar',
  'Africa/Tunis': 'ar',
  'Europe/Amsterdam': 'nl',
  'Europe/Athens': 'el',
  'Asia/Jakarta': 'id',
  'Asia/Makassar': 'id',
  'Asia/Jayapura': 'id',
  'Asia/Pontianak': 'id',
  'Europe/Warsaw': 'pl',
};

export interface LocaleDetectionOptions {
  locales?: readonly string[];
  timeZone?: string;
}

function parseLocaleTag(tag: string): { lang: string; region: string } {
  const parts = tag.trim().replace(/_/g, '-').split('-').filter(Boolean);
  const lang = (parts[0] ?? '').toLowerCase();
  // Region subtag is a 2-letter uppercase ISO 3166-1 code (may follow a 4-letter script subtag like zh-Hans-CN)
  const regionPart = parts.slice(1).find((part) => /^[a-zA-Z]{2}$/.test(part));
  return {
    lang,
    region: regionPart ? regionPart.toUpperCase() : '',
  };
}

function getRuntimeLocales(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : [];
}

function getRuntimeTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

/**
 * Resolves the best default Language A code for the user based on their browser locales
 * and system IANA timezone (so users in Bangladesh with an en-US browser UI still default to Bengali).
 */
export function detectDefaultLanguageCode(options?: LocaleDetectionOptions): string {
  const locales = options?.locales ?? getRuntimeLocales();
  const timeZone = options?.timeZone ?? getRuntimeTimeZone();

  const parsedLocales = locales.map(parseLocaleTag);

  // 1. Primary browser language if non-English and supported
  if (parsedLocales.length > 0) {
    const primary = parsedLocales[0];
    if (primary.lang && primary.lang !== 'en' && isSupportedLanguageCode(primary.lang)) {
      return primary.lang;
    }
  }

  // 2. Any secondary preferred non-English language configured in browser preferences
  for (let i = 1; i < parsedLocales.length; i += 1) {
    const candidate = parsedLocales[i];
    if (candidate.lang && candidate.lang !== 'en' && isSupportedLanguageCode(candidate.lang)) {
      return candidate.lang;
    }
  }

  // 3. Explicit country/region subtag on any locale (e.g. en-BD -> bn, en-JP -> ja)
  for (const candidate of parsedLocales) {
    if (candidate.region && REGION_TO_LANGUAGE[candidate.region]) {
      return REGION_TO_LANGUAGE[candidate.region];
    }
  }

  // 4. System IANA timezone (e.g. Asia/Dhaka -> bn, Asia/Tokyo -> ja)
  const cleanTz = timeZone.trim();
  if (cleanTz && TIMEZONE_TO_LANGUAGE[cleanTz]) {
    return TIMEZONE_TO_LANGUAGE[cleanTz];
  }

  // 5. Default fallback to Bengali as Verba's primary Language A
  return 'bn';
}

/**
 * Returns a non-colliding default [Language A, Language B] pair for first-time visitors.
 * Defaults to Bengali (Language A) paired with English (Language B).
 */
export function detectDefaultLanguagePair(options?: LocaleDetectionOptions): {
  sourceLang: string;
  targetLang: string;
} {
  const sourceLang = detectDefaultLanguageCode(options);
  const targetLang = sourceLang === 'en' ? 'ja' : 'en';
  return { sourceLang, targetLang };
}

export interface QuickPairShortcut {
  code: string;
  label: string;
  nativeLabel: string;
}

export const QUICK_PAIR_SHORTCUTS: readonly QuickPairShortcut[] = [
  { code: 'en', label: 'English', nativeLabel: 'EN' },
  { code: 'zh', label: 'Mandarin', nativeLabel: '中文' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
];

const RIGHT_TO_LEFT = new Set(['ar']);

/**
 * `lang` and `dir` attributes for text in a given language. Screen readers use `lang` to choose a
 * voice, browsers use it to choose fonts, and Arabic needs `dir` for correct punctuation.
 */
export function textAttributes(code: string): { lang: string; dir: 'ltr' | 'rtl' } {
  const language = getLanguageByCode(code);
  return { lang: language.bcp47, dir: RIGHT_TO_LEFT.has(language.code) ? 'rtl' : 'ltr' };
}
