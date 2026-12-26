/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdatePrompt } from './components/PWAUpdatePrompt';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';
import { useOfflinePacks } from './hooks/useOfflinePacks';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTranscriptHistory } from './hooks/useTranscriptHistory';
import { HAPTICS_STORAGE_KEY } from './utils/haptics';
import { swapLanguagePair } from './utils/interpreterState';
import {
  sanitizeSupportedLangCode,
  sanitizeVoicePreset,
  type VoicePreset,
} from './utils/languages';
import { OFFLINE_MODE_STORAGE_KEY } from './utils/offlinePacks';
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

const OfflinePacksView = lazy(() =>
  import('./components/OfflinePacksView').then((mod) => ({ default: mod.OfflinePacksView })),
);

const SOURCE_LANG_KEY = 'verba_source_lang';
const TARGET_LANG_KEY = 'verba_target_lang';
const VOICE_PRESET_KEY = 'verba_voice_preset';

function readLocalBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function readLocalString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function VerbaApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('interpret');
  const [sourceLang, setSourceLang] = useState(() =>
    sanitizeSupportedLangCode(readLocalString(SOURCE_LANG_KEY), 'en'),
  );
  const [targetLang, setTargetLang] = useState(() =>
    sanitizeSupportedLangCode(readLocalString(TARGET_LANG_KEY), 'ja'),
  );
  const [voicePreset, setVoicePreset] = useState<VoicePreset>(() =>
    sanitizeVoicePreset(readLocalString(VOICE_PRESET_KEY)),
  );
  const [delayPreset, setDelayPreset] = useState<TranslationDelayPreset>(() =>
    sanitizeDelayPreset(readLocalString(DELAY_PRESET_STORAGE_KEY)),
  );
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() =>
    readLocalBoolean(HAPTICS_STORAGE_KEY, true),
  );
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [faceToFace, setFaceToFace] = useState(false);
  const [offlineMode, setOfflineMode] = useState<boolean>(() =>
    readLocalBoolean(OFFLINE_MODE_STORAGE_KEY, false),
  );
  const [isLiveSessionActive, setIsLiveSessionActive] = useState(false);

  const deviceOnline = useOnlineStatus();
  const offlinePacks = useOfflinePacks();
  const history = useTranscriptHistory();

  useEffect(() => {
    try {
      window.localStorage.setItem(SOURCE_LANG_KEY, sourceLang);
      window.localStorage.setItem(TARGET_LANG_KEY, targetLang);
      window.localStorage.setItem(VOICE_PRESET_KEY, voicePreset);
      window.localStorage.setItem(DELAY_PRESET_STORAGE_KEY, delayPreset);
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, String(hapticsEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [sourceLang, targetLang, voicePreset, delayPreset, hapticsEnabled]);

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
      window.localStorage.setItem(OFFLINE_MODE_STORAGE_KEY, String(offlineMode));
    } catch {
      // Ignore storage errors
    }
  }, [offlineMode]);

  const handleSwapLanguages = () => {
    const [nextSource, nextTarget] = swapLanguagePair(sourceLang, targetLang);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#070c16] text-[#0b1220] dark:text-slate-100 flex flex-col transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#c59633] focus:text-[#0b1220] focus:font-semibold focus:text-sm focus:shadow-lg"
      >
        Skip to main content
      </a>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        downloadedCount={offlinePacks.downloadedCodes.length}
        isLiveActive={isLiveSessionActive}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleThemeMode(prev))}
      />

      <PWAUpdatePrompt isLiveSessionActive={isLiveSessionActive} />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-20 md:pb-10 focus:outline-none"
      >
        {/* Keep InterpreterView mounted across tab switches so live voice calls are never dropped */}
        <div className={activeTab === 'interpret' ? '' : 'hidden'} aria-hidden={activeTab !== 'interpret'}>
          <InterpreterView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            delayPreset={delayPreset}
            hapticsEnabled={hapticsEnabled}
            faceToFace={faceToFace}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            ephemeralMode={history.ephemeralMode}
            canUndoClear={history.canUndoClear}
            installedPacks={offlinePacks.installedPacks}
            turns={history.turns}
            onChangeSourceLang={setSourceLang}
            onChangeTargetLang={setTargetLang}
            onSwapLanguages={handleSwapLanguages}
            onChangeVoicePreset={setVoicePreset}
            onChangeDelayPreset={setDelayPreset}
            onToggleHaptics={() => setHapticsEnabled((prev) => !prev)}
            onToggleFaceToFace={() => setFaceToFace((prev) => !prev)}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onToggleEphemeralMode={history.toggleEphemeralMode}
            onOpenOfflinePacks={() => setActiveTab('offline')}
            onUpdateTurns={history.setTurns}
            onExportTurns={(fmt) => history.exportTurns(sourceLang, targetLang, fmt)}
            onClearTurns={history.clearTurnsWithUndo}
            onUndoClear={history.undoClear}
            onDismissUndo={history.dismissUndo}
            onLiveActiveChange={setIsLiveSessionActive}
          />
        </div>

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
              manifestPacks={offlinePacks.manifestPacks}
              installedPacks={offlinePacks.installedPacks}
              downloadProgress={offlinePacks.downloadProgress}
              storageSummary={offlinePacks.storageSummary}
              loadingManifest={offlinePacks.loadingManifest}
              packError={offlinePacks.packError}
              voicePreset={voicePreset}
              onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
              onDownloadPack={offlinePacks.installPack}
              onRemovePack={offlinePacks.uninstallPack}
              onClearPackError={offlinePacks.clearPackError}
              onUseOfflinePhrase={({ targetLang: packTarget, english, translated, note }) => {
                setSourceLang('en');
                setTargetLang(packTarget);
                history.setTurns((prev) => [
                  ...prev,
                  {
                    id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
        downloadedCount={offlinePacks.downloadedCodes.length}
        onOpenOfflinePacks={() => setActiveTab('offline')}
      />

      <MobileBottomNav
        activeTab={activeTab}
        isLiveActive={isLiveSessionActive}
        onSelectTab={setActiveTab}
      />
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
