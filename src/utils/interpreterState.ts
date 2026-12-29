export type SpeakerSide = 'a' | 'b';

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
  pronunciation?: string;
  tone?: 'polite' | 'casual';
}

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  langPattern: /^[a-z]{2}(-[A-Z]{2})?$/,
  culturalNoteMax: 600,
  turnSourceMax: 1000,
  turnTranslatedMax: 1500,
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
    tone?: 'polite' | 'casual';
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
      tone: params.tone ?? last.tone,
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
    tone: params.tone,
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
