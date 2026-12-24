/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, type User } from 'firebase/auth';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickMicView } from './components/QuickMicView';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  clearConversationHistory,
  loadRecentTurns,
  loadUserPreferences,
  saveConversationTurn,
  saveUserPreferences,
} from './lib/historyStore';

const OfflinePacksView = lazy(() =>
  import('./components/OfflinePacksView').then((mod) => ({ default: mod.OfflinePacksView })),
);
import { HAPTICS_STORAGE_KEY } from './utils/haptics';
import { swapLanguagePair, type ConversationTurn } from './utils/interpreterState';
import {
  detectDefaultLanguagePair,
  isSupportedLanguageCode,
  type VoicePreset,
} from './utils/languages';
import { OFFLINE_MODE_STORAGE_KEY, OFFLINE_PACK_STORAGE_KEY } from './utils/offlinePacks';
import {
  DELAY_PRESET_STORAGE_KEY,
  sanitizeDelayPreset,
  type TranslationDelayPreset,
} from './utils/speechTurnGate';
import {
  applyThemeToDocument,
  readInitialTheme,
  THEME_STORAGE_KEY,
  toggleThemeMode,
  type ThemeMode,
} from './utils/theme';

const SOURCE_LANG_KEY = 'verba_source_lang_v2';
const TARGET_LANG_KEY = 'verba_target_lang_v2';
const VOICE_PRESET_KEY = 'verba_voice_preset';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLocalString(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readInitialLanguagePair(): { sourceLang: string; targetLang: string } {
  const detected = detectDefaultLanguagePair();
  try {
    const savedSource = window.localStorage.getItem(SOURCE_LANG_KEY);
    const savedTarget = window.localStorage.getItem(TARGET_LANG_KEY);
    const sourceLang =
      savedSource && isSupportedLanguageCode(savedSource) ? savedSource : detected.sourceLang;
    let targetLang =
      savedTarget && isSupportedLanguageCode(savedTarget) ? savedTarget : detected.targetLang;
    if (targetLang === sourceLang) {
      targetLang = sourceLang === 'en' ? 'ja' : 'en';
    }
    return { sourceLang, targetLang };
  } catch {
    return detected;
  }
}

function persistLanguagePair(sourceLang: string, targetLang: string): void {
  try {
    window.localStorage.setItem(SOURCE_LANG_KEY, sourceLang);
    window.localStorage.setItem(TARGET_LANG_KEY, targetLang);
  } catch {
    // Ignore storage errors
  }
}

function VerbaApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('speak');
  const [initialPair] = useState(() => readInitialLanguagePair());
  const [sourceLang, setSourceLang] = useState(initialPair.sourceLang);
  const [targetLang, setTargetLang] = useState(initialPair.targetLang);
  const [voicePreset, setVoicePreset] = useState<VoicePreset>(
    () => readLocalString(VOICE_PRESET_KEY, 'mirror') as VoicePreset,
  );
  const [delayPreset, setDelayPreset] = useState<TranslationDelayPreset>(() =>
    sanitizeDelayPreset(readLocalString(DELAY_PRESET_STORAGE_KEY, 'natural')),
  );
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() =>
    readLocalJson<boolean>(HAPTICS_STORAGE_KEY, true),
  );
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [faceToFace, setFaceToFace] = useState(false);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [downloadedCodes, setDownloadedCodes] = useState<string[]>(() =>
    readLocalJson<string[]>(OFFLINE_PACK_STORAGE_KEY, []),
  );
  const [offlineMode, setOfflineMode] = useState<boolean>(() =>
    readLocalJson<boolean>(OFFLINE_MODE_STORAGE_KEY, false),
  );
  const [deviceOnline, setDeviceOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const savedTurnIdsRef = useRef<Set<string>>(new Set());

  // Subscribe to Firebase Auth readiness and hydrate cloud preferences + history once on sign-in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        savedTurnIdsRef.current.clear();
        setTurns([]);
        return;
      }

      const uid = nextUser.uid;
      void (async () => {
        try {
          const [prefs, cloudTurns] = await Promise.all([
            loadUserPreferences(uid),
            loadRecentTurns(uid, 40),
          ]);
          if (prefs) {
            setSourceLang(prefs.defaultSourceLang);
            setTargetLang(
              prefs.defaultTargetLang === prefs.defaultSourceLang
                ? prefs.defaultSourceLang === 'en'
                  ? 'ja'
                  : 'en'
                : prefs.defaultTargetLang,
            );
            setVoicePreset(prefs.voicePreset);
            setDelayPreset(prefs.delayPreset);
            setHapticsEnabled(prefs.hapticsEnabled);
          }
          savedTurnIdsRef.current = new Set(cloudTurns.map((t) => t.id));
          setTurns(cloudTurns);
        } catch {
          // Structured error already logged by handleFirestoreError; keep local session usable
        }
      })();
    });

    return unsubscribe;
  }, []);

  // Persist finalized turns to Firestore once per turn ID
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    for (const turn of turns) {
      if (turn.isLiveDraft || savedTurnIdsRef.current.has(turn.id)) continue;
      if (!turn.sourceText.trim() || !turn.translatedText.trim()) continue;
      savedTurnIdsRef.current.add(turn.id);
      void saveConversationTurn(uid, turn).catch(() => {
        savedTurnIdsRef.current.delete(turn.id);
      });
    }
  }, [turns, user]);

  useEffect(() => {
    try {
      window.localStorage.setItem(VOICE_PRESET_KEY, voicePreset);
      window.localStorage.setItem(DELAY_PRESET_STORAGE_KEY, delayPreset);
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, JSON.stringify(hapticsEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [voicePreset, delayPreset, hapticsEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_PACK_STORAGE_KEY, JSON.stringify(downloadedCodes));
    } catch {
      // Ignore storage errors
    }
  }, [downloadedCodes]);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_MODE_STORAGE_KEY, JSON.stringify(offlineMode));
    } catch {
      // Ignore storage errors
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

  const syncPreferencesToCloud = (next: {
    defaultSourceLang: string;
    defaultTargetLang: string;
    voicePreset: VoicePreset;
    delayPreset: TranslationDelayPreset;
    hapticsEnabled: boolean;
  }) => {
    if (!user?.uid) return;
    void saveUserPreferences(user.uid, next).catch(() => {
      // Keep UI responsive even if offline
    });
  };

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    try {
      await signOutUser();
    } catch {
      setAuthError('Could not sign out right now.');
    }
  };

  const handleChangeSourceLang = (code: string) => {
    const nextTarget = code === targetLang ? sourceLang : targetLang;
    setSourceLang(code);
    if (nextTarget !== targetLang) setTargetLang(nextTarget);
    persistLanguagePair(code, nextTarget);
    syncPreferencesToCloud({
      defaultSourceLang: code,
      defaultTargetLang: nextTarget,
      voicePreset,
      delayPreset,
      hapticsEnabled,
    });
  };

  const handleChangeTargetLang = (code: string) => {
    const nextSource = code === sourceLang ? targetLang : sourceLang;
    if (nextSource !== sourceLang) setSourceLang(nextSource);
    setTargetLang(code);
    persistLanguagePair(nextSource, code);
    syncPreferencesToCloud({
      defaultSourceLang: nextSource,
      defaultTargetLang: code,
      voicePreset,
      delayPreset,
      hapticsEnabled,
    });
  };

  const handleSwapLanguages = () => {
    const [nextSource, nextTarget] = swapLanguagePair(sourceLang, targetLang);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    persistLanguagePair(nextSource, nextTarget);
    syncPreferencesToCloud({
      defaultSourceLang: nextSource,
      defaultTargetLang: nextTarget,
      voicePreset,
      delayPreset,
      hapticsEnabled,
    });
  };

  const handleChangeVoicePreset = (nextVoice: VoicePreset) => {
    setVoicePreset(nextVoice);
    syncPreferencesToCloud({
      defaultSourceLang: sourceLang,
      defaultTargetLang: targetLang,
      voicePreset: nextVoice,
      delayPreset,
      hapticsEnabled,
    });
  };

  const handleChangeDelayPreset = (nextDelay: TranslationDelayPreset) => {
    setDelayPreset(nextDelay);
    syncPreferencesToCloud({
      defaultSourceLang: sourceLang,
      defaultTargetLang: targetLang,
      voicePreset,
      delayPreset: nextDelay,
      hapticsEnabled,
    });
  };

  const handleToggleHaptics = () => {
    const nextHaptics = !hapticsEnabled;
    setHapticsEnabled(nextHaptics);
    syncPreferencesToCloud({
      defaultSourceLang: sourceLang,
      defaultTargetLang: targetLang,
      voicePreset,
      delayPreset,
      hapticsEnabled: nextHaptics,
    });
  };

  const handleClearHistory = () => {
    setTurns([]);
    savedTurnIdsRef.current.clear();
    if (user?.uid) {
      void clearConversationHistory(user.uid).catch(() => {
        // Ignore if offline
      });
    }
  };

  const isAuthenticated = Boolean(user);

  return (
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#070c16] text-[#0b1220] dark:text-slate-100 flex flex-col transition-colors">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        downloadedCount={downloadedCodes.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleThemeMode(prev))}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-20 md:pb-10">
        {authError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'speak' && (
          <QuickMicView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            delayPreset={delayPreset}
            hapticsEnabled={hapticsEnabled}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            isAuthenticated={isAuthenticated}
            authReady={authReady}
            signingIn={signingIn}
            recentTurns={turns}
            onSignIn={() => void handleSignIn()}
            onChangeSourceLang={handleChangeSourceLang}
            onChangeTargetLang={handleChangeTargetLang}
            onSwapLanguages={handleSwapLanguages}
            onOpenInterpret={() => setActiveTab('interpret')}
            onOpenOfflinePacks={() => setActiveTab('offline')}
            onAppendTurn={(turn) => setTurns((prev) => [...prev, turn])}
          />
        )}

        {activeTab === 'interpret' && (
          <InterpreterView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            delayPreset={delayPreset}
            hapticsEnabled={hapticsEnabled}
            faceToFace={faceToFace}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            downloadedCodes={downloadedCodes}
            turns={turns}
            isAuthenticated={isAuthenticated}
            authReady={authReady}
            signingIn={signingIn}
            onSignIn={() => void handleSignIn()}
            onChangeSourceLang={handleChangeSourceLang}
            onChangeTargetLang={handleChangeTargetLang}
            onSwapLanguages={handleSwapLanguages}
            onChangeVoicePreset={handleChangeVoicePreset}
            onChangeDelayPreset={handleChangeDelayPreset}
            onToggleHaptics={handleToggleHaptics}
            onToggleFaceToFace={() => setFaceToFace((prev) => !prev)}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onOpenOfflinePacks={() => setActiveTab('offline')}
            onClearHistory={handleClearHistory}
            onUpdateTurns={setTurns}
          />
        )}

        {activeTab === 'offline' && (
          <Suspense
            fallback={
              <div
                role="status"
                className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400 text-center"
              >
                Loading offline language packs…
              </div>
            }
          >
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
          </Suspense>
        )}
      </main>

      <HopeTheoryFooter />

      <OfflineIndicator
        downloadedCount={downloadedCodes.length}
        onOpenOfflinePacks={() => setActiveTab('offline')}
      />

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
