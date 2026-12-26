import type { VoicePreset } from './languages';

export type SpeakerSide = 'a' | 'b';

export type PhraseCategory =
  | 'essentials'
  | 'dining'
  | 'transit'
  | 'hotel'
  | 'emergency'
  | 'custom';

export interface ConversationTurn {
  id: string;
  speaker: SpeakerSide;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  timestamp: string;
  isLiveDraft?: boolean;
  culturalNote?: string;
}

export interface SavedPhraseItem {
  id: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  category: PhraseCategory;
  culturalNote: string;
  isSeed?: boolean;
  createdAtMs?: number;
}

export interface SavedSessionItem {
  id: string;
  sourceLang: string;
  targetLang: string;
  title: string;
  previewText: string;
  turnCount: number;
  status: 'active' | 'archived';
  createdAtMs?: number;
}

export interface CulturalAnalysis {
  summary: string;
  etiquetteTips: string[];
  recommendedPhrase: string;
  pronunciationGuide: string;
  watchOuts: string[];
}

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  langPattern: /^[a-z]{2}(-[A-Z]{2})?$/,
  phraseSourceMax: 500,
  phraseTranslatedMax: 800,
  culturalNoteMax: 600,
  sessionTitleMax: 120,
  sessionPreviewMax: 300,
  turnSourceMax: 1000,
  turnTranslatedMax: 1500,
  validCategories: ['essentials', 'dining', 'transit', 'hotel', 'emergency', 'custom'] as const,
  validVoices: ['mirror', 'Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'] as const,
};

export function truncateText(input: string, maxLength: number): string {
  const cleaned = input.trim();
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength).trimEnd();
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function sanitizeLangCode(code: string, fallback = 'en'): string {
  const trimmed = code.trim();
  if (BLUEPRINT_LIMITS.langPattern.test(trimmed)) return trimmed;
  const base = trimmed.toLowerCase().slice(0, 2);
  return BLUEPRINT_LIMITS.langPattern.test(base) ? base : fallback;
}

export function sanitizePhrasePayload(input: {
  ownerId: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  category: PhraseCategory;
  culturalNote?: string;
}) {
  const sourceText = truncateText(input.sourceText, BLUEPRINT_LIMITS.phraseSourceMax);
  const translatedText = truncateText(input.translatedText, BLUEPRINT_LIMITS.phraseTranslatedMax);
  if (!sourceText || !translatedText) {
    throw new Error('Both source text and translated text are required.');
  }
  const category: PhraseCategory = (BLUEPRINT_LIMITS.validCategories as readonly string[]).includes(
    input.category,
  )
    ? input.category
    : 'custom';

  return {
    ownerId: sanitizeId(input.ownerId),
    sourceLang: sanitizeLangCode(input.sourceLang, 'en'),
    targetLang: sanitizeLangCode(input.targetLang, 'ja'),
    sourceText,
    translatedText,
    category,
    culturalNote: truncateText(input.culturalNote ?? '', BLUEPRINT_LIMITS.culturalNoteMax),
  };
}

export function sanitizeProfilePayload(input: {
  ownerId: string;
  defaultSourceLang: string;
  defaultTargetLang: string;
  voicePreset: VoicePreset;
  faceToFaceDefault: boolean;
}) {
  const voicePreset: VoicePreset = (BLUEPRINT_LIMITS.validVoices as readonly string[]).includes(
    input.voicePreset,
  )
    ? input.voicePreset
    : 'mirror';

  return {
    ownerId: sanitizeId(input.ownerId),
    defaultSourceLang: sanitizeLangCode(input.defaultSourceLang, 'en'),
    defaultTargetLang: sanitizeLangCode(input.defaultTargetLang, 'ja'),
    voicePreset,
    faceToFaceDefault: Boolean(input.faceToFaceDefault),
  };
}

export function sanitizeSessionPayload(input: {
  ownerId: string;
  sourceLang: string;
  targetLang: string;
  title: string;
  previewText: string;
  turnCount: number;
}) {
  const title = truncateText(input.title, BLUEPRINT_LIMITS.sessionTitleMax) || 'Travel conversation';
  return {
    ownerId: sanitizeId(input.ownerId),
    sourceLang: sanitizeLangCode(input.sourceLang, 'en'),
    targetLang: sanitizeLangCode(input.targetLang, 'ja'),
    title,
    previewText: truncateText(input.previewText, BLUEPRINT_LIMITS.sessionPreviewMax),
    turnCount: Math.max(0, Math.min(500, Math.floor(input.turnCount))),
    status: 'active' as const,
  };
}

export function sanitizeTurnPayload(input: {
  sessionId: string;
  ownerId: string;
  speaker: SpeakerSide;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
}) {
  const sourceText = truncateText(input.sourceText, BLUEPRINT_LIMITS.turnSourceMax);
  const translatedText = truncateText(input.translatedText, BLUEPRINT_LIMITS.turnTranslatedMax);
  if (!sourceText || !translatedText) {
    throw new Error('Turn requires non-empty source and translated text.');
  }
  return {
    sessionId: sanitizeId(input.sessionId),
    ownerId: sanitizeId(input.ownerId),
    speaker: input.speaker === 'b' ? ('b' as const) : ('a' as const),
    sourceLang: sanitizeLangCode(input.sourceLang, 'en'),
    targetLang: sanitizeLangCode(input.targetLang, 'ja'),
    sourceText,
    translatedText,
  };
}

export function swapLanguagePair(langA: string, langB: string): [string, string] {
  return [langB, langA];
}

export function mergeStreamingText(current: string, delta: string): string {
  if (!delta) return current;
  if (!current) return delta.trimStart();
  if (delta.startsWith(current)) return delta;
  const needsSpace =
    !/\s$/.test(current) &&
    !/^[\s.,!?;:、。！？]/.test(delta) &&
    /[a-zA-Z0-9]$/.test(current) &&
    /^[a-zA-Z0-9]/.test(delta);
  return needsSpace ? `${current} ${delta}` : `${current}${delta}`;
}

export function upsertLiveDraftTurn(
  turns: ConversationTurn[],
  params: {
    speaker: SpeakerSide;
    sourceLang: string;
    targetLang: string;
    inputDelta?: string;
    outputDelta?: string;
    timestamp: string;
  },
): ConversationTurn[] {
  const last = turns[turns.length - 1];
  if (last && last.isLiveDraft && last.speaker === params.speaker) {
    const updated: ConversationTurn = {
      ...last,
      sourceText: params.inputDelta
        ? mergeStreamingText(last.sourceText, params.inputDelta)
        : last.sourceText,
      translatedText: params.outputDelta
        ? mergeStreamingText(last.translatedText, params.outputDelta)
        : last.translatedText,
    };
    return [...turns.slice(0, -1), updated];
  }
  const nextTurn: ConversationTurn = {
    id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    speaker: params.speaker,
    sourceLang: params.sourceLang,
    targetLang: params.targetLang,
    sourceText: params.inputDelta ? params.inputDelta.trimStart() : '',
    translatedText: params.outputDelta ? params.outputDelta.trimStart() : '',
    timestamp: params.timestamp,
    isLiveDraft: true,
  };
  return [...turns, nextTurn];
}

export function finalizeLiveDraftTurns(turns: ConversationTurn[]): ConversationTurn[] {
  return turns
    .map((turn) => (turn.isLiveDraft ? { ...turn, isLiveDraft: false } : turn))
    .filter((turn) => turn.sourceText.trim().length > 0 || turn.translatedText.trim().length > 0);
}

/** Combines saved turns with turns already on screen, without duplicates; on-screen turns win. */
export function mergeTurns(
  saved: ConversationTurn[],
  onScreen: ConversationTurn[],
): ConversationTurn[] {
  const onScreenIds = new Set(onScreen.map((turn) => turn.id));
  return [...saved.filter((turn) => !onScreenIds.has(turn.id)), ...onScreen];
}

export function filterPhrases(
  phrases: SavedPhraseItem[],
  category: PhraseCategory | 'all',
  searchQuery: string,
): SavedPhraseItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return phrases.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      item.sourceText.toLowerCase().includes(normalizedQuery) ||
      item.translatedText.toLowerCase().includes(normalizedQuery) ||
      item.culturalNote.toLowerCase().includes(normalizedQuery)
    );
  });
}

export const SEED_CONVERSATION_TURNS: ConversationTurn[] = [
  {
    id: 'seed_turn_1',
    speaker: 'a',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Thank you for meeting today. Could we review the rollout timeline before lunch?',
    translatedText: '本日はお時間をいただきありがとうございます。昼食前に展開スケジュールを確認できますか？',
    timestamp: '10:12',
    culturalNote: 'Using polite business Japanese ("honjitsu wa o-jikan wo itadaki...") sets a respectful executive tone.',
  },
  {
    id: 'seed_turn_2',
    speaker: 'b',
    sourceLang: 'ja',
    targetLang: 'en',
    sourceText: 'はい、もちろんです。まず主なマイルストーンから確認しましょう。',
    translatedText: 'Yes, of course. Let’s start by walking through the key milestones.',
    timestamp: '10:12',
  },
];

export const ESSENTIAL_TRAVEL_PHRASES: SavedPhraseItem[] = [
  {
    id: 'seed_phrase_agenda',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Could we align on the next steps and action owners before we wrap up?',
    translatedText: '終了前に、次のステップと担当者について認識を合わせてもよろしいですか？',
    category: 'essentials',
    culturalNote: 'Clear closing recap phrasing works well across partner and client briefings.',
    isSeed: true,
  },
  {
    id: 'seed_phrase_platform',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Which platform does the next express train to the airport depart from?',
    translatedText: '次の空港行きの特急電車は何番線から出発しますか？',
    category: 'transit',
    culturalNote: 'Platform numbers are followed by "bansen" (番線).',
    isSeed: true,
  },
  {
    id: 'seed_phrase_allergy',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'I have a severe peanut and tree nut allergy. Does this dish contain any nuts?',
    translatedText: 'ピーナッツとナッツ類に重いアレルギーがあります。この料理にナッツは入っていますか？',
    category: 'emergency',
    culturalNote: 'Show this caption directly to kitchen staff during client dinners to verify sauces and oils.',
    isSeed: true,
  },
  {
    id: 'seed_phrase_checkin',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'I have a reservation under my name. Could I leave my luggage before check-in?',
    translatedText: '予約をしています。チェックイン前に荷物を預かっていただけますか？',
    category: 'hotel',
    culturalNote: 'Most business hotels gladly store luggage ahead of afternoon meetings.',
    isSeed: true,
  },
  {
    id: 'seed_phrase_receipt',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Do you accept corporate credit cards, and could I get an itemized receipt?',
    translatedText: 'クレジットカードは使えますか？明細付きの領収書をいただけますか？',
    category: 'dining',
    culturalNote: 'Ask for a "ryoushuusho" (領収書) for corporate expense reporting.',
    isSeed: true,
  },
  {
    id: 'seed_phrase_pharmacy',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Where is the nearest open pharmacy or medical clinic?',
    translatedText: '一番近くで開いている薬局や病院はどこですか？',
    category: 'emergency',
    culturalNote: 'Specify whether you need a drugstore ("yakkyoku") or a doctor ("byouin").',
    isSeed: true,
  },
];
