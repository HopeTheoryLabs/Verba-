import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  BLUEPRINT_LIMITS,
  sanitizeId,
  sanitizeLangCode,
  truncateText,
  type ConversationTurn,
} from '../utils/interpreterState';
import type { VoicePreset } from '../utils/languages';
import { sanitizeDelayPreset, type TranslationDelayPreset } from '../utils/speechTurnGate';
import { auth, firebaseApp, firestoreDatabaseId } from './firebase';

// This module pulls in the Firestore SDK, so import it dynamically and only for signed-in users.
const db = getFirestore(firebaseApp, firestoreDatabaseId);
const DELETE_BATCH_SIZE = 200;
const TURN_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export type HistoryPageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface HistoryTurnPage {
  turns: ConversationTurn[];
  cursor: HistoryPageCursor;
  hasMore: boolean;
}

/** Logs the operation and error code only: no user ID, email address or transcript text. */
function reportFailure(operation: string, error: unknown): never {
  const code = (error as { code?: string }).code ?? 'unknown';
  console.error(`Cloud history: ${operation} failed (${code})`);
  throw new Error(`Cloud history: ${operation} failed.`, { cause: error });
}

export interface CloudUserPreferences {
  defaultSourceLang: string;
  defaultTargetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
  saveHistory?: boolean;
}

export async function loadUserPreferences(uid: string): Promise<CloudUserPreferences | null> {
  const safeUid = sanitizeId(uid);
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const voicePreset: VoicePreset = (
      BLUEPRINT_LIMITS.validVoices as readonly string[]
    ).includes(String(data.voicePreset))
      ? (data.voicePreset as VoicePreset)
      : 'mirror';
    return {
      defaultSourceLang: sanitizeLangCode(String(data.defaultSourceLang ?? 'bn'), 'bn'),
      defaultTargetLang: sanitizeLangCode(String(data.defaultTargetLang ?? 'en'), 'en'),
      voicePreset,
      delayPreset: sanitizeDelayPreset(String(data.delayPreset ?? 'natural')),
      hapticsEnabled: typeof data.hapticsEnabled === 'boolean' ? data.hapticsEnabled : true,
      saveHistory: typeof data.saveHistory === 'boolean' ? data.saveHistory : true,
    };
  } catch (error) {
    reportFailure('load preferences', error);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: CloudUserPreferences,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;
  const safeUid = sanitizeId(uid);
  const voicePreset: VoicePreset = (
    BLUEPRINT_LIMITS.validVoices as readonly string[]
  ).includes(prefs.voicePreset)
    ? prefs.voicePreset
    : 'mirror';

  const payload = {
    ownerId: safeUid,
    defaultSourceLang: sanitizeLangCode(prefs.defaultSourceLang, 'bn'),
    defaultTargetLang: sanitizeLangCode(prefs.defaultTargetLang, 'en'),
    voicePreset,
    delayPreset: sanitizeDelayPreset(prefs.delayPreset),
    hapticsEnabled: Boolean(prefs.hapticsEnabled),
    saveHistory: prefs.saveHistory !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', safeUid), payload, { merge: false });
  } catch (error) {
    reportFailure('save preferences', error);
  }
}

export async function loadRecentTurnsPage(
  uid: string,
  maxItems = 40,
  cursor: HistoryPageCursor = null,
): Promise<HistoryTurnPage> {
  const safeUid = sanitizeId(uid);
  const pageSize = Math.max(1, Math.min(50, maxItems));
  try {
    const constraints = [
      where('ownerId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(pageSize + 1),
    ];
    const q = query(collection(db, 'users', safeUid, 'turns'), ...constraints);
    const snapshot = await getDocs(q);
    const hasMore = snapshot.docs.length > pageSize;
    const pageDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const loaded: ConversationTurn[] = pageDocs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        speaker: data.speaker === 'b' ? 'b' : 'a',
        sourceLang: sanitizeLangCode(String(data.sourceLang ?? 'bn'), 'bn'),
        targetLang: sanitizeLangCode(String(data.targetLang ?? 'en'), 'en'),
        sourceText: String(data.sourceText ?? ''),
        translatedText: String(data.translatedText ?? ''),
        timestamp: String(data.timestamp ?? ''),
        culturalNote: typeof data.culturalNote === 'string' ? data.culturalNote : undefined,
      };
    });
    return {
      turns: loaded.toReversed(),
      cursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    reportFailure('load history', error);
  }
}

export async function loadRecentTurns(uid: string, maxItems = 40): Promise<ConversationTurn[]> {
  const page = await loadRecentTurnsPage(uid, maxItems);
  return page.turns;
}

export async function saveConversationTurn(
  uid: string,
  turn: ConversationTurn,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;

  const safeUid = sanitizeId(uid);
  const safeTurnId = sanitizeId(turn.id);
  const sourceText = truncateText(turn.sourceText, BLUEPRINT_LIMITS.turnSourceMax);
  const translatedText = truncateText(turn.translatedText, BLUEPRINT_LIMITS.turnTranslatedMax);
  if (!sourceText || !translatedText) return;

  const payload: Record<string, unknown> = {
    ownerId: safeUid,
    speaker: turn.speaker === 'b' ? 'b' : 'a',
    sourceLang: sanitizeLangCode(turn.sourceLang, 'bn'),
    targetLang: sanitizeLangCode(turn.targetLang, 'en'),
    sourceText,
    translatedText,
    timestamp: truncateText(turn.timestamp || '00:00', 16) || '00:00',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + TURN_TTL_MS),
  };

  if (turn.culturalNote) {
    const cleanNote = truncateText(turn.culturalNote, BLUEPRINT_LIMITS.culturalNoteMax);
    if (cleanNote) {
      payload.culturalNote = cleanNote;
    }
  }

  try {
    await setDoc(doc(db, 'users', safeUid, 'turns', safeTurnId), payload);
  } catch (error) {
    reportFailure('save turn', error);
  }
}

/** Permanently deletes a single saved conversation turn. */
export async function deleteConversationTurn(uid: string, turnId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;

  const safeUid = sanitizeId(uid);
  const safeTurnId = sanitizeId(turnId);
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'turns', safeTurnId));
  } catch (error) {
    reportFailure('delete turn', error);
  }
}

/** Permanently deletes every saved turn, in batches until none remain. */
export async function clearConversationHistory(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;

  const safeUid = sanitizeId(uid);
  const nextBatch = query(
    collection(db, 'users', safeUid, 'turns'),
    where('ownerId', '==', safeUid),
    limit(DELETE_BATCH_SIZE),
  );
  try {
    for (;;) {
      const snapshot = await getDocs(nextBatch);
      if (snapshot.empty) return;
      const batch = writeBatch(db);
      for (const docSnap of snapshot.docs) batch.delete(docSnap.ref);
      await batch.commit();
      if (snapshot.size < DELETE_BATCH_SIZE) return;
    }
  } catch (error) {
    reportFailure('delete history', error);
  }
}

/** Deletes all saved turns and the user's cloud preferences document. */
export async function deleteUserAccountData(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;

  await clearConversationHistory(uid);
  const safeUid = sanitizeId(uid);
  try {
    await deleteDoc(doc(db, 'users', safeUid));
  } catch (error) {
    reportFailure('delete account data', error);
  }
}
