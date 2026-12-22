/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { OfflineIndicator } from './components/OfflineIndicator';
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
import type { VoicePreset } from './utils/languages';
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

const SOURCE_LANG_KEY = 'verba_source_lang';
const TARGET_LANG_KEY = 'verba_target_lang';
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

function VerbaApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('interpret');
  const [sourceLang, setSourceLang] = useState(() => readLocalString(SOURCE_LANG_KEY, 'en'));
  const [targetLang, setTargetLang] = useState(() => readLocalString(TARGET_LANG_KEY, 'ja'));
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
      window.localStorage.setItem(SOURCE_LANG_KEY, sourceLang);
      window.localStorage.setItem(TARGET_LANG_KEY, targetLang);
      window.localStorage.setItem(VOICE_PRESET_KEY, voicePreset);
      window.localStorage.setItem(DELAY_PRESET_STORAGE_KEY, delayPreset);
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, JSON.stringify(hapticsEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [sourceLang, targetLang, voicePreset, delayPreset, hapticsEnabled]);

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

  const handleSwapLanguages = () => {
    const [nextSource, nextTarget] = swapLanguagePair(sourceLang, targetLang);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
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
            onChangeSourceLang={setSourceLang}
            onChangeTargetLang={setTargetLang}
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
