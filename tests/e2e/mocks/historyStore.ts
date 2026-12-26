import type { CloudUserPreferences } from '../../../src/lib/historyStore';
import type { ConversationTurn } from '../../../src/utils/interpreterState';

const TURNS_KEY = 'verba_e2e_turns';
const PREFS_KEY = 'verba_e2e_prefs';

function readTurns(): ConversationTurn[] {
  try {
    const raw = window.localStorage.getItem(TURNS_KEY);
    return raw ? (JSON.parse(raw) as ConversationTurn[]) : [];
  } catch {
    return [];
  }
}

export async function loadUserPreferences(_uid: string): Promise<CloudUserPreferences | null> {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as CloudUserPreferences) : null;
  } catch {
    return null;
  }
}

export async function saveUserPreferences(
  _uid: string,
  prefs: CloudUserPreferences,
): Promise<void> {
  window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export async function loadRecentTurnsPage(
  _uid: string,
  maxItems = 40,
  _cursor: unknown = null,
) {
  const all = readTurns();
  return {
    turns: all.slice(-maxItems),
    cursor: null,
    hasMore: all.length > maxItems,
  };
}

export async function loadRecentTurns(_uid: string, maxItems = 40): Promise<ConversationTurn[]> {
  return readTurns().slice(-maxItems);
}

export async function saveConversationTurn(_uid: string, turn: ConversationTurn): Promise<void> {
  const existing = readTurns().filter((t) => t.id !== turn.id);
  existing.push(turn);
  window.localStorage.setItem(TURNS_KEY, JSON.stringify(existing));
}

export async function deleteConversationTurn(_uid: string, turnId: string): Promise<void> {
  const remaining = readTurns().filter((t) => t.id !== turnId);
  window.localStorage.setItem(TURNS_KEY, JSON.stringify(remaining));
}

export async function clearConversationHistory(_uid: string): Promise<void> {
  window.localStorage.setItem(TURNS_KEY, JSON.stringify([]));
}

export async function deleteUserAccountData(_uid: string): Promise<void> {
  window.localStorage.removeItem(TURNS_KEY);
  window.localStorage.removeItem(PREFS_KEY);
}
