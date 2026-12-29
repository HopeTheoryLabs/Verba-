import type { ConversationTurn } from './interpreterState';
import type { OfflineTranslationMatch } from './offlinePacks';

export function currentTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function createTurn(
  turn: Omit<ConversationTurn, 'id' | 'timestamp' | 'isLiveDraft'>,
): ConversationTurn {
  return {
    ...turn,
    id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: currentTimeLabel(),
    culturalNote: turn.culturalNote || undefined,
    pronunciation: turn.pronunciation?.trim() || undefined,
  };
}

const APPROXIMATE_NOTE = 'Closest saved phrase to';

/** True when an offline turn shows a similar saved phrase rather than what was actually said. */
export function isApproximateTurn(turn: ConversationTurn): boolean {
  return turn.culturalNote?.startsWith(APPROXIMATE_NOTE) ?? false;
}

/**
 * Builds a turn from an offline phrasebook match. When the saved phrase is not exactly what was
 * said, the turn shows the saved phrase as its source, so nobody believes their own words were
 * translated.
 */
export function createOfflineTurn(
  input: string,
  match: OfflineTranslationMatch,
  direction: Pick<ConversationTurn, 'speaker' | 'sourceLang' | 'targetLang'>,
): ConversationTurn {
  const notes = [
    match.isExact ? '' : `${APPROXIMATE_NOTE} “${input}”. Check it before you use it`,
    match.note,
    'Offline pack',
  ];
  return createTurn({
    ...direction,
    sourceText: match.isExact ? input : match.matchedSource,
    translatedText: match.translatedText,
    pronunciation: match.pronunciation || undefined,
    culturalNote: notes.filter(Boolean).join(' · '),
  });
}
