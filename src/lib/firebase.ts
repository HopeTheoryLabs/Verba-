import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  sanitizeId,
  sanitizePhrasePayload,
  sanitizeProfilePayload,
  sanitizeSessionPayload,
  sanitizeTurnPayload,
  type ConversationTurn,
  type PhraseCategory,
  type SavedPhraseItem,
  type SavedSessionItem,
} from '../utils/interpreterState';
import type { VoicePreset } from '../utils/languages';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity verification per Firebase integration spec
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export interface TravelerProfileData {
  defaultSourceLang: string;
  defaultTargetLang: string;
  voicePreset: VoicePreset;
  faceToFaceDefault: boolean;
}

export async function loadTravelerProfile(uid: string): Promise<TravelerProfileData | null> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      defaultSourceLang: String(data.defaultSourceLang || 'en'),
      defaultTargetLang: String(data.defaultTargetLang || 'ja'),
      voicePreset: (data.voicePreset as VoicePreset) || 'mirror',
      faceToFaceDefault: Boolean(data.faceToFaceDefault),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTravelerProfile(
  uid: string,
  prefs: TravelerProfileData,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const payload = sanitizeProfilePayload({
    ownerId: safeUid,
    ...prefs,
  });
  try {
    const ref = doc(db, 'users', safeUid);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        defaultSourceLang: payload.defaultSourceLang,
        defaultTargetLang: payload.defaultTargetLang,
        voicePreset: payload.voicePreset,
        faceToFaceDefault: payload.faceToFaceDefault,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSavedPhrases(
  uid: string,
  onData: (phrases: SavedPhraseItem[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'phrases';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedPhraseItem[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | undefined;
        return {
          id: docSnap.id,
          sourceLang: String(d.sourceLang || 'en'),
          targetLang: String(d.targetLang || 'ja'),
          sourceText: String(d.sourceText || ''),
          translatedText: String(d.translatedText || ''),
          category: (d.category as PhraseCategory) || 'custom',
          culturalNote: String(d.culturalNote || ''),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        };
      });
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export async function createSavedPhrase(
  uid: string,
  input: {
    sourceLang: string;
    targetLang: string;
    sourceText: string;
    translatedText: string;
    category: PhraseCategory;
    culturalNote?: string;
  },
): Promise<string> {
  const phraseId = sanitizeId(`phrase_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `phrases/${phraseId}`;
  const payload = sanitizePhrasePayload({
    ownerId: uid,
    ...input,
  });
  try {
    await setDoc(doc(db, 'phrases', phraseId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return phraseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedPhrase(phraseId: string): Promise<void> {
  const safeId = sanitizeId(phraseId);
  const path = `phrases/${safeId}`;
  try {
    await deleteDoc(doc(db, 'phrases', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveConversationSession(
  uid: string,
  params: {
    sourceLang: string;
    targetLang: string;
    title: string;
    turns: ConversationTurn[];
  },
): Promise<string> {
  const sessionId = sanitizeId(`session_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const sessionPath = `sessions/${sessionId}`;
  const validTurns = params.turns.filter(
    (t) => t.sourceText.trim().length > 0 && t.translatedText.trim().length > 0,
  );
  const previewText =
    validTurns[validTurns.length - 1]?.translatedText ||
    validTurns[0]?.sourceText ||
    'Saved conversation';

  const sessionPayload = sanitizeSessionPayload({
    ownerId: uid,
    sourceLang: params.sourceLang,
    targetLang: params.targetLang,
    title: params.title,
    previewText,
    turnCount: validTurns.length,
  });

  try {
    await setDoc(doc(db, 'sessions', sessionId), {
      ...sessionPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (validTurns.length > 0) {
      const batch = writeBatch(db);
      validTurns.slice(0, 30).forEach((turn, idx) => {
        const turnId = sanitizeId(`turn_${idx + 1}_${Date.now()}`);
        const turnPayload = sanitizeTurnPayload({
          sessionId,
          ownerId: uid,
          speaker: turn.speaker,
          sourceLang: turn.sourceLang,
          targetLang: turn.targetLang,
          sourceText: turn.sourceText,
          translatedText: turn.translatedText,
        });
        batch.set(doc(db, 'sessions', sessionId, 'turns', turnId), {
          ...turnPayload,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
  }
}

export async function loadSavedSessions(uid: string): Promise<SavedSessionItem[]> {
  const path = 'sessions';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snapshot = await getDocs(q);
    const items: SavedSessionItem[] = snapshot.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as Timestamp | undefined;
      return {
        id: docSnap.id,
        sourceLang: String(d.sourceLang || 'en'),
        targetLang: String(d.targetLang || 'ja'),
        title: String(d.title || 'Travel conversation'),
        previewText: String(d.previewText || ''),
        turnCount: Number(d.turnCount || 0),
        status: d.status === 'archived' ? 'archived' : 'active',
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
    items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function archiveSavedSession(sessionId: string): Promise<void> {
  const safeId = sanitizeId(sessionId);
  const path = `sessions/${safeId}`;
  try {
    await updateDoc(doc(db, 'sessions', safeId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedSession(sessionId: string): Promise<void> {
  const safeId = sanitizeId(sessionId);
  const path = `sessions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'sessions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
