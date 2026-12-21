/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ConciergeView } from './components/ConciergeView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { OfflinePacksView } from './components/OfflinePacksView';
import { PhrasebookView } from './components/PhrasebookView';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';
import { TranscribeView } from './components/TranscribeView';
import {
  archiveSavedSession,
  auth,
  createSavedPhrase,
  deleteSavedPhrase,
  deleteSavedSession,
  loadSavedSessions,
  loadTravelerProfile,
  saveConversationSession,
  saveTravelerProfile,
  signInWithGoogle,
  signOutUser,
  subscribeSavedPhrases,
} from './lib/firebase';
import {
  ESSENTIAL_TRAVEL_PHRASES,
  SEED_CONVERSATION_TURNS,
  swapLanguagePair,
  type ConversationTurn,
  type PhraseCategory,
  type SavedPhraseItem,
  type SavedSessionItem,
} from './utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from './utils/languages';
import {
  OFFLINE_MODE_STORAGE_KEY,
  OFFLINE_PACK_STORAGE_KEY,
} from './utils/offlinePacks';

const LOCAL_PHRASES_KEY = 'verba_local_phrases_v1';
const LOCAL_SESSIONS_KEY = 'verba_local_sessions_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function VerbaApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('interpret');
  const [sourceLang, setSourceLang] = useState('en');
  const [targetLang, setTargetLang] = useState('ja');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>('mirror');
  const [faceToFace, setFaceToFace] = useState(false);

  const [turns, setTurns] = useState<ConversationTurn[]>(SEED_CONVERSATION_TURNS);
  const [sessionSaveStatus, setSessionSaveStatus] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [appNotice, setAppNotice] = useState<string | null>(null);

  const [localPhrases, setLocalPhrases] = useState<SavedPhraseItem[]>(() =>
    readLocalJson<SavedPhraseItem[]>(LOCAL_PHRASES_KEY, []),
  );
  const [cloudPhrases, setCloudPhrases] = useState<SavedPhraseItem[]>([]);

  const [localSessions, setLocalSessions] = useState<SavedSessionItem[]>(() =>
    readLocalJson<SavedSessionItem[]>(LOCAL_SESSIONS_KEY, []),
  );
  const [cloudSessions, setCloudSessions] = useState<SavedSessionItem[]>([]);

  const [downloadedCodes, setDownloadedCodes] = useState<string[]>(() =>
    readLocalJson<string[]>(OFFLINE_PACK_STORAGE_KEY, []),
  );
  const [offlineMode, setOfflineMode] = useState<boolean>(() =>
    readLocalJson<boolean>(OFFLINE_MODE_STORAGE_KEY, false),
  );
  const [deviceOnline, setDeviceOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_PACK_STORAGE_KEY, JSON.stringify(downloadedCodes));
    } catch {
      // Ignore storage quota errors
    }
  }, [downloadedCodes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_MODE_STORAGE_KEY, JSON.stringify(offlineMode));
    } catch {
      // Ignore storage quota errors
    }
  }, [offlineMode]);

  useEffect(() => {
    const handleOnline = () => setDeviceOnline(true);
    const handleOffline = () => setDeviceOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load traveler profile, saved phrases (live sync), and sessions when authenticated
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setCloudPhrases([]);
      setCloudSessions([]);
      return;
    }

    let cancelled = false;

    void loadTravelerProfile(uid)
      .then((profile) => {
        if (cancelled || !profile) return;
        setSourceLang(profile.defaultSourceLang);
        setTargetLang(profile.defaultTargetLang);
        setVoicePreset(profile.voicePreset);
        setFaceToFace(profile.faceToFaceDefault);
      })
      .catch((err) => {
        console.error('Could not load traveler profile:', err);
      });

    void loadSavedSessions(uid)
      .then((items) => {
        if (!cancelled) setCloudSessions(items);
      })
      .catch((err) => {
        console.error('Could not load saved sessions:', err);
      });

    const unsubPhrases = subscribeSavedPhrases(
      uid,
      (items) => {
        setCloudPhrases(items);
      },
      (err) => {
        setAppNotice(`Cloud phrasebook sync error: ${err.message}`);
      },
    );

    return () => {
      cancelled = true;
      unsubPhrases();
    };
  }, [authReady, uid]);

  // Persist guest local lists
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_PHRASES_KEY, JSON.stringify(localPhrases));
    } catch {
      // ignore storage quota errors
    }
  }, [localPhrases]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(localSessions));
    } catch {
      // ignore storage quota errors
    }
  }, [localSessions]);

  const syncProfilePrefs = (next: {
    defaultSourceLang: string;
    defaultTargetLang: string;
    voicePreset: VoicePreset;
    faceToFaceDefault: boolean;
  }) => {
    if (!uid) return;
    void saveTravelerProfile(uid, next).catch((err) => {
      console.error('Failed to sync profile preferences:', err);
    });
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAppNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAppNotice(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAppNotice(null);
    try {
      await signOutUser();
    } catch (err) {
      setAppNotice(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwapLanguages = () => {
    const [nextSource, nextTarget] = swapLanguagePair(sourceLang, targetLang);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    syncProfilePrefs({
      defaultSourceLang: nextSource,
      defaultTargetLang: nextTarget,
      voicePreset,
      faceToFaceDefault: faceToFace,
    });
  };

  const handleAddPhrase = async (input: {
    sourceLang: string;
    targetLang: string;
    sourceText: string;
    translatedText: string;
    category: PhraseCategory;
    culturalNote: string;
  }) => {
    if (uid) {
      await createSavedPhrase(uid, input);
    } else {
      const nextItem: SavedPhraseItem = {
        id: `local_phrase_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...input,
        createdAtMs: Date.now(),
      };
      setLocalPhrases((prev) => [nextItem, ...prev]);
    }
  };

  const handleDeletePhrase = async (phraseId: string) => {
    if (uid) {
      await deleteSavedPhrase(phraseId);
    } else {
      setLocalPhrases((prev) => prev.filter((item) => item.id !== phraseId));
    }
  };

  const handleSaveSession = async () => {
    const validTurns = turns.filter((t) => t.sourceText.trim() && t.translatedText.trim());
    if (validTurns.length === 0) return;

    const title = `${getLanguageByCode(sourceLang).name} – ${getLanguageByCode(targetLang).name} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;

    if (uid) {
      await saveConversationSession(uid, {
        sourceLang,
        targetLang,
        title,
        turns: validTurns,
      });
      const refreshed = await loadSavedSessions(uid);
      setCloudSessions(refreshed);
      setSessionSaveStatus('Conversation saved to your cloud history.');
    } else {
      const nextSession: SavedSessionItem = {
        id: `local_session_${Date.now()}`,
        sourceLang,
        targetLang,
        title,
        previewText: validTurns[validTurns.length - 1].translatedText,
        turnCount: validTurns.length,
        status: 'active',
        createdAtMs: Date.now(),
      };
      setLocalSessions((prev) => [nextSession, ...prev]);
      setSessionSaveStatus('Conversation saved on this device. Sign in to sync across trips.');
    }

    window.setTimeout(() => setSessionSaveStatus(null), 4000);
  };

  const handleArchiveSession = async (sessionId: string) => {
    if (uid) {
      await archiveSavedSession(sessionId);
      setCloudSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status: 'archived' } : s)),
      );
    } else {
      setLocalSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status: 'archived' } : s)),
      );
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (uid) {
      await deleteSavedSession(sessionId);
      setCloudSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } else {
      setLocalSessions((prev) => prev.filter((s) => s.id !== sessionId));
    }
  };

  const combinedPhrases: SavedPhraseItem[] = [
    ...(uid ? cloudPhrases : localPhrases),
    ...ESSENTIAL_TRAVEL_PHRASES,
  ];
  const combinedSessions: SavedSessionItem[] = uid ? cloudSessions : localSessions;

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-slate-900 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-20 md:pb-10">
        {appNotice && (
          <div
            role="status"
            className="mb-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center justify-between gap-4"
          >
            <span>{appNotice}</span>
            <button
              type="button"
              onClick={() => setAppNotice(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'interpret' && (
          <InterpreterView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            faceToFace={faceToFace}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            downloadedCodes={downloadedCodes}
            turns={turns}
            quickPhrases={combinedPhrases}
            onChangeSourceLang={(code) => {
              setSourceLang(code);
              syncProfilePrefs({
                defaultSourceLang: code,
                defaultTargetLang: targetLang,
                voicePreset,
                faceToFaceDefault: faceToFace,
              });
            }}
            onChangeTargetLang={(code) => {
              setTargetLang(code);
              syncProfilePrefs({
                defaultSourceLang: sourceLang,
                defaultTargetLang: code,
                voicePreset,
                faceToFaceDefault: faceToFace,
              });
            }}
            onSwapLanguages={handleSwapLanguages}
            onChangeVoicePreset={(voice) => {
              setVoicePreset(voice);
              syncProfilePrefs({
                defaultSourceLang: sourceLang,
                defaultTargetLang: targetLang,
                voicePreset: voice,
                faceToFaceDefault: faceToFace,
              });
            }}
            onToggleFaceToFace={() => {
              const next = !faceToFace;
              setFaceToFace(next);
              syncProfilePrefs({
                defaultSourceLang: sourceLang,
                defaultTargetLang: targetLang,
                voicePreset,
                faceToFaceDefault: next,
              });
            }}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onOpenOfflinePacks={() => setActiveTab('offline')}
            onUpdateTurns={setTurns}
            onSavePhraseFromTurn={async (turn) => {
              await handleAddPhrase({
                sourceLang: turn.sourceLang,
                targetLang: turn.targetLang,
                sourceText: turn.sourceText,
                translatedText: turn.translatedText,
                category: 'custom',
                culturalNote: turn.culturalNote || '',
              });
            }}
            onSaveSession={handleSaveSession}
            sessionSaveStatus={sessionSaveStatus}
          />
        )}

        {activeTab === 'concierge' && (
          <ConciergeView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            onSaveRecommendedPhrase={async ({ sourceText, translatedText, culturalNote }) => {
              await handleAddPhrase({
                sourceLang,
                targetLang,
                sourceText,
                translatedText,
                category: 'essentials',
                culturalNote,
              });
            }}
          />
        )}

        {activeTab === 'transcribe' && (
          <TranscribeView sourceLang={sourceLang} targetLang={targetLang} />
        )}

        {activeTab === 'phrasebook' && (
          <PhrasebookView
            user={user}
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            phrases={combinedPhrases}
            sessions={combinedSessions}
            onAddPhrase={handleAddPhrase}
            onDeletePhrase={handleDeletePhrase}
            onSendPhraseToInterpreter={(phrase) => {
              setSourceLang(phrase.sourceLang);
              setTargetLang(phrase.targetLang);
              setTurns((prev) => [
                ...prev,
                {
                  id: `turn_${Date.now()}`,
                  speaker: 'a',
                  sourceLang: phrase.sourceLang,
                  targetLang: phrase.targetLang,
                  sourceText: phrase.sourceText,
                  translatedText: phrase.translatedText,
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  }),
                  culturalNote: phrase.culturalNote || undefined,
                },
              ]);
              setActiveTab('interpret');
            }}
            onArchiveSession={handleArchiveSession}
            onDeleteSession={handleDeleteSession}
            onSignIn={() => void handleSignIn()}
          />
        )}

        {activeTab === 'offline' && (
          <OfflinePacksView
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            downloadedCodes={downloadedCodes}
            voicePreset={voicePreset}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onDownloadPack={(code) => {
              setDownloadedCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
            }}
            onRemovePack={(code) => {
              setDownloadedCodes((prev) => prev.filter((c) => c !== code));
            }}
            onUseOfflinePhrase={({ targetLang: packTarget, english, translated, note }) => {
              setSourceLang('en');
              setTargetLang(packTarget);
              setTurns((prev) => [
                ...prev,
                {
                  id: `turn_${Date.now()}`,
                  speaker: 'a',
                  sourceLang: 'en',
                  targetLang: packTarget,
                  sourceText: english,
                  translatedText: translated,
                  timestamp: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  }),
                  culturalNote: note || 'Offline pack',
                },
              ]);
              setActiveTab('interpret');
            }}
          />
        )}
      </main>

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VerbaApp />
    </ErrorBoundary>
  );
}
