export interface TravelLanguage {
  code: string;
  bcp47: string;
  name: string;
  nativeName: string;
  regionHint: string;
  sampleGreeting: string;
  rtl?: boolean;
}

export type VoicePreset = 'mirror' | 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface VoiceOption {
  id: VoicePreset;
  label: string;
  detail: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'mirror', label: 'Mirror Speaker', detail: 'Preserves each traveler’s natural tone' },
  { id: 'Kore', label: 'Kore', detail: 'Clear, balanced studio voice' },
  { id: 'Zephyr', label: 'Zephyr', detail: 'Warm, approachable cadence' },
  { id: 'Puck', label: 'Puck', detail: 'Crisp, upbeat phrasing' },
  { id: 'Charon', label: 'Charon', detail: 'Calm, low-register delivery' },
  { id: 'Fenrir', label: 'Fenrir', detail: 'Steady, articulated tone' },
];

const DEFAULT_LANGUAGE: TravelLanguage = {
  code: 'en',
  bcp47: 'en-US',
  name: 'English',
  nativeName: 'English',
  regionHint: 'Global',
  sampleGreeting: 'Excuse me, could you help me?',
};

export const TRAVEL_LANGUAGES: TravelLanguage[] = [
  DEFAULT_LANGUAGE,
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', regionHint: 'Japan', sampleGreeting: 'すみません、助けていただけますか？' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', regionHint: 'Spain & LatAm', sampleGreeting: 'Disculpe, ¿podría ayudarme?' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', regionHint: 'France & Canada', sampleGreeting: 'Excusez-moi, pourriez-vous m’aider ?' },
  { code: 'zh', bcp47: 'zh-CN', name: 'Mandarin', nativeName: '中文', regionHint: 'China & Taiwan', sampleGreeting: '请问，您能帮我一下吗？' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어', regionHint: 'South Korea', sampleGreeting: '실례합니다, 좀 도와주시겠어요?' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', regionHint: 'DACH', sampleGreeting: 'Entschuldigung, könnten Sie mir helfen?' },
  { code: 'it', bcp47: 'it-IT', name: 'Italian', nativeName: 'Italiano', regionHint: 'Italy', sampleGreeting: 'Mi scusi, potrebbe aiutarmi?' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português', regionHint: 'Brazil & Portugal', sampleGreeting: 'Com licença, pode me ajudar?' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', regionHint: 'MENA', sampleGreeting: 'عذرًا، هل يمكنك مساعدتي؟', rtl: true },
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
  const normalized = (code.trim().toLowerCase().split('-')[0] ?? '');
  return (
    TRAVEL_LANGUAGES.find((lang) => lang.code === normalized) ?? DEFAULT_LANGUAGE
  );
}

export function isSupportedLanguageCode(code: string): boolean {
  const normalized = (code.trim().toLowerCase().split('-')[0] ?? '');
  return TRAVEL_LANGUAGES.some((lang) => lang.code === normalized);
}

export function sanitizeVoicePreset(raw: string | null | undefined): VoicePreset {
  if (raw && VOICE_OPTIONS.some((v) => v.id === raw)) {
    return raw as VoicePreset;
  }
  return 'mirror';
}

export function sanitizeSupportedLangCode(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const normalized = (raw.trim().toLowerCase().split('-')[0] ?? '');
  return isSupportedLanguageCode(normalized) ? normalized : fallback;
}

export function getLanguageDirection(code: string): 'rtl' | 'ltr' {
  return getLanguageByCode(code).rtl ? 'rtl' : 'ltr';
}
