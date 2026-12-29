import type { ConversationTurn } from './interpreterState';
import { isSupportedLanguageCode, sanitizeConversationTone, type ConversationTone } from './languages';

export const FAVORITES_STORAGE_KEY = 'verba_favorite_phrases_v1';
export const MAX_FAVORITE_PHRASES = 200;

export interface FavoritePhrase {
  id: string;
  key: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  culturalNote?: string;
  tone?: ConversationTone;
  savedAt: string;
}

export interface FavoriteCandidate {
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  culturalNote?: string;
  tone?: ConversationTone;
}

/** Normalized deduplication key so identical translations are never saved twice. */
export function createFavoriteKey(
  sourceLang: string,
  targetLang: string,
  sourceText: string,
  translatedText: string,
): string {
  const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${norm(sourceLang)}|${norm(targetLang)}|${norm(sourceText)}|${norm(translatedText)}`;
}

export function isTurnFavorited(
  favorites: readonly FavoritePhrase[],
  turn: Pick<ConversationTurn, 'sourceLang' | 'targetLang' | 'sourceText' | 'translatedText'>,
): boolean {
  if (!turn.translatedText.trim()) return false;
  const key = createFavoriteKey(
    turn.sourceLang,
    turn.targetLang,
    turn.sourceText,
    turn.translatedText,
  );
  return favorites.some((item) => item.key === key);
}

/**
 * Adds a candidate phrase to the top of the list if not already saved, or removes it if already starred.
 */
export function toggleFavoritePhrase(
  favorites: readonly FavoritePhrase[],
  candidate: FavoriteCandidate,
): { next: FavoritePhrase[]; added: boolean } {
  const sourceText = candidate.sourceText.trim();
  const translatedText = candidate.translatedText.trim();
  if (!translatedText) {
    return { next: [...favorites], added: false };
  }

  const key = createFavoriteKey(
    candidate.sourceLang,
    candidate.targetLang,
    sourceText,
    translatedText,
  );
  const exists = favorites.some((item) => item.key === key);
  if (exists) {
    return {
      next: favorites.filter((item) => item.key !== key),
      added: false,
    };
  }

  const entry: FavoritePhrase = {
    id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key,
    sourceLang: candidate.sourceLang,
    targetLang: candidate.targetLang,
    sourceText: sourceText || translatedText,
    translatedText,
    pronunciation: candidate.pronunciation?.trim() || undefined,
    culturalNote: candidate.culturalNote?.trim() || undefined,
    tone: candidate.tone,
    savedAt: new Date().toISOString(),
  };

  return {
    next: [entry, ...favorites].slice(0, MAX_FAVORITE_PHRASES),
    added: true,
  };
}

export function removeFavoriteById(
  favorites: readonly FavoritePhrase[],
  id: string,
): FavoritePhrase[] {
  return favorites.filter((item) => item.id !== id);
}

export function sanitizeStoredFavorites(raw: unknown): FavoritePhrase[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: FavoritePhrase[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const sourceLang = typeof record.sourceLang === 'string' ? record.sourceLang : '';
    const targetLang = typeof record.targetLang === 'string' ? record.targetLang : '';
    const sourceText = typeof record.sourceText === 'string' ? record.sourceText.trim() : '';
    const translatedText =
      typeof record.translatedText === 'string' ? record.translatedText.trim() : '';
    if (
      !isSupportedLanguageCode(sourceLang) ||
      !isSupportedLanguageCode(targetLang) ||
      !translatedText
    ) {
      continue;
    }
    const key = createFavoriteKey(sourceLang, targetLang, sourceText, translatedText);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: typeof record.id === 'string' && record.id ? record.id : `fav_${result.length + 1}`,
      key,
      sourceLang,
      targetLang,
      sourceText: sourceText || translatedText,
      translatedText,
      pronunciation:
        typeof record.pronunciation === 'string' && record.pronunciation.trim()
          ? record.pronunciation.trim()
          : undefined,
      culturalNote:
        typeof record.culturalNote === 'string' && record.culturalNote.trim()
          ? record.culturalNote.trim()
          : undefined,
      tone:
        record.tone === 'polite' || record.tone === 'casual'
          ? sanitizeConversationTone(record.tone)
          : undefined,
      savedAt:
        typeof record.savedAt === 'string' && record.savedAt
          ? record.savedAt
          : new Date().toISOString(),
    });
    if (result.length >= MAX_FAVORITE_PHRASES) break;
  }
  return result;
}

export function loadFavoritePhrases(): FavoritePhrase[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStoredFavorites(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveFavoritePhrases(favorites: readonly FavoritePhrase[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // Ignore storage quota or private mode errors
  }
}
