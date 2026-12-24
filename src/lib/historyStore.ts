import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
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
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface CloudUserPreferences {
  defaultSourceLang: string;
  defaultTargetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
}

export async function loadUserPreferences(uid: string): Promise<CloudUserPreferences | null> {
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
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
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: CloudUserPreferences,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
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
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', safeUid), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function loadRecentTurns(uid: string, maxItems = 40): Promise<ConversationTurn[]> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/turns`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'turns'),
      where('ownerId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(Math.max(1, Math.min(50, maxItems))),
    );
    const snapshot = await getDocs(q);
    const loaded: ConversationTurn[] = snapshot.docs.map((docSnap) => {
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
    return loaded.reverse();
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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

  const docPath = `users/${safeUid}/turns/${safeTurnId}`;
  const payload: Record<string, unknown> = {
    ownerId: safeUid,
    speaker: turn.speaker === 'b' ? 'b' : 'a',
    sourceLang: sanitizeLangCode(turn.sourceLang, 'bn'),
    targetLang: sanitizeLangCode(turn.targetLang, 'en'),
    sourceText,
    translatedText,
    timestamp: truncateText(turn.timestamp || '00:00', 16) || '00:00',
    createdAt: serverTimestamp(),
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
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function clearConversationHistory(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) return;

  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/turns`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'turns'),
      where('ownerId', '==', safeUid),
      limit(50),
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return;
    const batch = writeBatch(db);
    for (const docSnap of snapshot.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
