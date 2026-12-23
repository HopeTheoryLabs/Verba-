/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickMicView } from './components/QuickMicView';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';

const OfflinePacksView = lazy(() =>
  import('./components/OfflinePacksView').then((mod) => ({ default: mod.OfflinePacksView })),
);
import { HAPTICS_STORAGE_KEY } from './utils/haptics';
import {
  SEED_CONVERSATION_TURNS,
  swapLanguagePair,
  type ConversationTurn,
} from './utils/interpreterState';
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
  const [turns, setTurns] = useState<ConversationTurn[]>(SEED_CONVERSATION_TURNS);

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

  const handleChangeSourceLang = (code: string) => {
    const nextTarget = code === targetLang ? sourceLang : targetLang;
    setSourceLang(code);
    if (nextTarget !== targetLang) setTargetLang(nextTarget);
    persistLanguagePair(code, nextTarget);
  };

  const handleChangeTargetLang = (code: string) => {
    const nextSource = code === sourceLang ? targetLang : sourceLang;
    if (nextSource !== sourceLang) setSourceLang(nextSource);
    setTargetLang(code);
    persistLanguagePair(nextSource, code);
  };

  const handleSwapLanguages = () => {
    const [nextSource, nextTarget] = swapLanguagePair(sourceLang, targetLang);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    persistLanguagePair(nextSource, nextTarget);
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#070c16] text-[#0b1220] dark:text-slate-100 flex flex-col transition-colors">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        downloadedCount={downloadedCodes.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleThemeMode(prev))}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-20 md:pb-10">
        {activeTab === 'speak' && (
          <QuickMicView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            delayPreset={delayPreset}
            hapticsEnabled={hapticsEnabled}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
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
            onChangeSourceLang={handleChangeSourceLang}
            onChangeTargetLang={handleChangeTargetLang}
            onSwapLanguages={handleSwapLanguages}
            onChangeVoicePreset={setVoicePreset}
            onChangeDelayPreset={setDelayPreset}
            onToggleHaptics={() => setHapticsEnabled((prev) => !prev)}
            onToggleFaceToFace={() => setFaceToFace((prev) => !prev)}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onOpenOfflinePacks={() => setActiveTab('offline')}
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
