/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { LegalDocKind } from './components/LegalModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickMicView } from './components/QuickMicView';
import type { ShowCardPayload } from './components/ShowCardModal';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';
import { UpdateNotice } from './components/UpdateNotice';
import { AudioDiagnosticsProvider } from './contexts/AudioDiagnosticsContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { UiLocaleProvider, useUiLocale } from './contexts/UiLocaleContext';
import { useCloudAccount } from './hooks/useCloudAccount';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useUsageBalance } from './hooks/useUsageBalance';
import type { CloudUserPreferences } from './lib/historyStore';
import { HAPTICS_STORAGE_KEY } from './utils/haptics';
import { swapLanguagePair, type ConversationTurn } from './utils/interpreterState';
import {
  detectDefaultLanguagePair,
  isSupportedLanguageCode,
  PLAYBACK_RATE_STORAGE_KEY,
  sanitizeConversationTone,
  sanitizePlaybackRate,
  sanitizeVoicePreset,
  TONE_STORAGE_KEY,
  type ConversationTone,
  type PlaybackRate,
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
import { createTurn } from './utils/turns';

const loadInterpreterView = () => import('./components/InterpreterView');
const loadOfflinePacksView = () => import('./components/OfflinePacksView');

const InterpreterView = lazy(() =>
  loadInterpreterView().then((mod) => ({ default: mod.InterpreterView })),
);
const OfflinePacksView = lazy(() =>
  loadOfflinePacksView().then((mod) => ({ default: mod.OfflinePacksView })),
);
const AccountPrivacyModal = lazy(() =>
  import('./components/AccountPrivacyModal').then((mod) => ({ default: mod.AccountPrivacyModal })),
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((mod) => ({ default: mod.LegalModal })),
);
const OpenSourceCreditsModal = lazy(() =>
  import('./components/OpenSourceCreditsModal').then((mod) => ({
    default: mod.OpenSourceCreditsModal,
  })),
);
const ShowCardModal = lazy(() =>
  import('./components/ShowCardModal').then((mod) => ({ default: mod.ShowCardModal })),
);

function prefetchTabChunk(tab: AppTab): void {
  if (tab === 'interpret') void loadInterpreterView();
  else if (tab === 'offline') void loadOfflinePacksView();
}

const SOURCE_LANG_KEY = 'verba_source_lang_v2';
const TARGET_LANG_KEY = 'verba_target_lang_v2';
const VOICE_PRESET_KEY = 'verba_voice_preset';
const SAVE_HISTORY_KEY = 'verba_save_history';

/** Reads JSON from localStorage, falling back when it is missing, corrupt or the wrong shape. */
function readLocalJson<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const value: unknown = JSON.parse(raw);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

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
  const { t } = useUiLocale();
  const [activeTab, setActiveTab] = useState<AppTab>('speak');
  const [initialPair] = useState(() => readInitialLanguagePair());
  const [sourceLang, setSourceLang] = useState(initialPair.sourceLang);
  const [targetLang, setTargetLang] = useState(initialPair.targetLang);
  const [voicePreset, setVoicePreset] = useState<VoicePreset>(() =>
    sanitizeVoicePreset(readLocalString(VOICE_PRESET_KEY, 'mirror')),
  );
  const [delayPreset, setDelayPreset] = useState<TranslationDelayPreset>(() =>
    sanitizeDelayPreset(readLocalString(DELAY_PRESET_STORAGE_KEY, 'natural')),
  );
  const [tone, setTone] = useState<ConversationTone>(() =>
    sanitizeConversationTone(readLocalString(TONE_STORAGE_KEY, 'polite')),
  );
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() =>
    sanitizePlaybackRate(readLocalString(PLAYBACK_RATE_STORAGE_KEY, '1')),
  );
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() =>
    readLocalJson(HAPTICS_STORAGE_KEY, true, isBoolean),
  );
  const [saveHistory, setSaveHistory] = useState<boolean>(() =>
    readLocalJson(SAVE_HISTORY_KEY, true, isBoolean),
  );
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [faceToFace, setFaceToFace] = useState(false);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [legalDoc, setLegalDoc] = useState<LegalDocKind | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [activeShowCard, setActiveShowCard] = useState<ShowCardPayload | null>(null);

  const [downloadedCodes, setDownloadedCodes] = useState<string[]>(() =>
    readLocalJson(OFFLINE_PACK_STORAGE_KEY, [], isStringArray),
  );
  const [offlineMode, setOfflineMode] = useState<boolean>(() =>
    readLocalJson(OFFLINE_MODE_STORAGE_KEY, false, isBoolean),
  );
  const deviceOnline = useOnlineStatus();

  const applyCloudPreferences = useCallback((prefs: CloudUserPreferences) => {
    const { defaultSourceLang, defaultTargetLang } = prefs;
    if (
      isSupportedLanguageCode(defaultSourceLang) &&
      isSupportedLanguageCode(defaultTargetLang) &&
      defaultSourceLang !== defaultTargetLang
    ) {
      setSourceLang(defaultSourceLang);
      setTargetLang(defaultTargetLang);
    }
    setVoicePreset(prefs.voicePreset);
    setDelayPreset(prefs.delayPreset);
    setHapticsEnabled(prefs.hapticsEnabled);
    if (typeof prefs.saveHistory === 'boolean') {
      setSaveHistory(prefs.saveHistory);
    }
  }, []);

  const account = useCloudAccount({
    turns,
    setTurns,
    saveHistory,
    onPreferencesLoaded: applyCloudPreferences,
  });
  const { user, authReady, signingIn, accountError } = account;
  const usage = useUsageBalance({
    userId: user?.uid ?? null,
    isOnline: deviceOnline && !offlineMode,
    activitySignal: turns.length,
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(VOICE_PRESET_KEY, voicePreset);
      window.localStorage.setItem(DELAY_PRESET_STORAGE_KEY, delayPreset);
      window.localStorage.setItem(TONE_STORAGE_KEY, tone);
      window.localStorage.setItem(PLAYBACK_RATE_STORAGE_KEY, String(playbackRate));
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, JSON.stringify(hapticsEnabled));
      window.localStorage.setItem(SAVE_HISTORY_KEY, JSON.stringify(saveHistory));
    } catch {
      // Ignore storage errors
    }
  }, [voicePreset, delayPreset, tone, playbackRate, hapticsEnabled, saveHistory]);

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

  const selectTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };

  const syncPreferences = (changed: Partial<CloudUserPreferences>) => {
    account.savePreferences({
      defaultSourceLang: sourceLang,
      defaultTargetLang: targetLang,
      voicePreset,
      delayPreset,
      hapticsEnabled,
      saveHistory,
      ...changed,
    });
  };

  const changeLanguagePair = (nextSource: string, nextTarget: string) => {
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    persistLanguagePair(nextSource, nextTarget);
    syncPreferences({ defaultSourceLang: nextSource, defaultTargetLang: nextTarget });
  };

  // Picking the language already on the other side swaps the pair.
  const handleChangeSourceLang = (code: string) =>
    changeLanguagePair(code, code === targetLang ? sourceLang : targetLang);
  const handleChangeTargetLang = (code: string) =>
    changeLanguagePair(code === sourceLang ? targetLang : sourceLang, code);
  const handleSwapLanguages = () => changeLanguagePair(...swapLanguagePair(sourceLang, targetLang));

  const handleChangeVoicePreset = (next: VoicePreset) => {
    setVoicePreset(next);
    syncPreferences({ voicePreset: next });
  };
  const handleChangeDelayPreset = (next: TranslationDelayPreset) => {
    setDelayPreset(next);
    syncPreferences({ delayPreset: next });
  };
  const handleTogglePlaybackRate = () => setPlaybackRate((prev) => (prev === 1 ? 0.8 : 1));
  const handleToggleHaptics = () => {
    setHapticsEnabled(!hapticsEnabled);
    syncPreferences({ hapticsEnabled: !hapticsEnabled });
  };
  const handleToggleSaveHistory = () => {
    setSaveHistory(!saveHistory);
    syncPreferences({ saveHistory: !saveHistory });
  };

  const isAuthenticated = Boolean(user);

  return (
    <div className="min-h-screen bg-[#EFECE6] dark:bg-[#0B0B0A] text-[#111110] dark:text-[#F3F2EE] flex flex-col transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-[2px] focus:bg-[#D9381E] focus:px-4 focus:py-2 focus:text-xs focus:font-mono focus:font-semibold focus:text-white"
      >
        {t.nav.skipToContent}
      </a>
      <TopBar
        activeTab={activeTab}
        onSelectTab={selectTab}
        onPrefetchTab={prefetchTabChunk}
        downloadedCount={downloadedCodes.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleThemeMode(prev))}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        onSignIn={() => void account.signIn()}
        onSignOut={() => void account.signOut()}
        usageBalance={usage.balance}
        usageRefreshing={usage.refreshing}
        onRefreshUsage={() => void usage.refresh()}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-12 outline-none"
      >
        {accountError && (
          <div
            role="alert"
            className="mb-5 rounded-[2px] border border-red-300 dark:border-red-900/80 bg-red-50 dark:bg-red-950/50 px-4 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3"
          >
            <span>{accountError}</span>
            <button
              type="button"
              onClick={account.dismissAccountError}
              className="font-mono font-semibold hover:underline cursor-pointer"
            >
              {t.nav.dismiss}
            </button>
          </div>
        )}

        {activeTab === 'speak' && (
          <QuickMicView
            sourceLang={sourceLang}
            targetLang={targetLang}
            voicePreset={voicePreset}
            delayPreset={delayPreset}
            tone={tone}
            playbackRate={playbackRate}
            hapticsEnabled={hapticsEnabled}
            offlineMode={offlineMode}
            deviceOnline={deviceOnline}
            isAuthenticated={isAuthenticated}
            authReady={authReady}
            signingIn={signingIn}
            recentTurns={turns}
            onSignIn={() => void account.signIn()}
            onChangeSourceLang={handleChangeSourceLang}
            onChangeTargetLang={handleChangeTargetLang}
            onSwapLanguages={handleSwapLanguages}
            onChangeTone={setTone}
            onTogglePlaybackRate={handleTogglePlaybackRate}
            onOpenInterpret={() => {
              setFaceToFace(false);
              selectTab('interpret');
            }}
            onOpenDualView={() => {
              setFaceToFace(true);
              selectTab('interpret');
            }}
            onOpenOfflinePacks={() => selectTab('offline')}
            onShowCard={setActiveShowCard}
            onAppendTurn={(turn) => setTurns((prev) => [...prev, turn])}
            onUpdateTurn={(turnId, updater) =>
              setTurns((prev) => prev.map((item) => (item.id === turnId ? updater(item) : item)))
            }
          />
        )}

        {activeTab === 'interpret' && (
          <Suspense
            fallback={
              <div
                role="status"
                className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] p-8 text-xs font-mono text-[#595751] dark:text-[#A3A19A] text-center"
              >
                Loading interpreter console…
              </div>
            }
          >
            <InterpreterView
              sourceLang={sourceLang}
              targetLang={targetLang}
              voicePreset={voicePreset}
              delayPreset={delayPreset}
              tone={tone}
              playbackRate={playbackRate}
              hapticsEnabled={hapticsEnabled}
              saveHistory={saveHistory}
              faceToFace={faceToFace}
              offlineMode={offlineMode}
              deviceOnline={deviceOnline}
              downloadedCodes={downloadedCodes}
              turns={turns}
              isAuthenticated={isAuthenticated}
              authReady={authReady}
              signingIn={signingIn}
              onSignIn={() => void account.signIn()}
              onChangeSourceLang={handleChangeSourceLang}
              onChangeTargetLang={handleChangeTargetLang}
              onSwapLanguages={handleSwapLanguages}
              onChangeVoicePreset={handleChangeVoicePreset}
              onChangeDelayPreset={handleChangeDelayPreset}
              onChangeTone={setTone}
              onTogglePlaybackRate={handleTogglePlaybackRate}
              onToggleHaptics={handleToggleHaptics}
              onToggleFaceToFace={() => setFaceToFace((prev) => !prev)}
              onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
              onOpenOfflinePacks={() => selectTab('offline')}
              onDeleteTurn={account.deleteTurn}
              onClearHistory={account.clearHistory}
              hasMoreHistory={account.hasMoreHistory}
              loadingOlder={account.loadingOlder}
              onLoadOlderTurns={() => void account.loadOlderTurns()}
              onShowCard={setActiveShowCard}
              onUpdateTurns={setTurns}
            />
          </Suspense>
        )}

        {activeTab === 'offline' && (
          <Suspense
            fallback={
              <div
                role="status"
                className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] p-8 text-xs font-mono text-[#595751] dark:text-[#A3A19A] text-center"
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
              playbackRate={playbackRate}
              onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
              onDownloadPack={(code) => {
                setDownloadedCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
              }}
              onRemovePack={(code) => {
                setDownloadedCodes((prev) => prev.filter((c) => c !== code));
              }}
              onShowCard={setActiveShowCard}
              onUseOfflinePhrase={({
                targetLang: packTarget,
                english,
                translated,
                pronunciation,
                note,
              }) => {
                changeLanguagePair('en', packTarget);
                setTurns((prev) => [
                  ...prev,
                  createTurn({
                    speaker: 'a',
                    sourceLang: 'en',
                    targetLang: packTarget,
                    sourceText: english,
                    translatedText: translated,
                    pronunciation: pronunciation || undefined,
                    culturalNote: note || 'Offline pack',
                  }),
                ]);
                selectTab('interpret');
              }}
            />
          </Suspense>
        )}
      </main>

      <HopeTheoryFooter
        onOpenPrivacy={() => setLegalDoc('privacy')}
        onOpenTerms={() => setLegalDoc('terms')}
        onOpenDataControls={() => setPrivacyOpen(true)}
        onOpenCredits={() => setCreditsOpen(true)}
      />

      {legalDoc && (
        <Suspense fallback={null}>
          <LegalModal
            doc={legalDoc}
            onClose={() => setLegalDoc(null)}
            onSwitchDoc={setLegalDoc}
          />
        </Suspense>
      )}

      {privacyOpen && (
        <Suspense fallback={null}>
          <AccountPrivacyModal
            open={privacyOpen}
            user={user}
            saveHistory={saveHistory}
            turnCount={turns.length}
            onClose={() => setPrivacyOpen(false)}
            onToggleSaveHistory={handleToggleSaveHistory}
            onClearHistory={account.clearHistory}
            onDeleteAccount={account.deleteAccount}
          />
        </Suspense>
      )}

      {creditsOpen && (
        <Suspense fallback={null}>
          <OpenSourceCreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} />
        </Suspense>
      )}

      {activeShowCard && (
        <Suspense fallback={null}>
          <ShowCardModal
            card={activeShowCard}
            voicePreset={voicePreset}
            playbackRate={playbackRate}
            preferOffline={offlineMode || !deviceOnline || !isAuthenticated}
            onClose={() => setActiveShowCard(null)}
          />
        </Suspense>
      )}

      <OfflineIndicator
        isOnline={deviceOnline}
        downloadedCount={downloadedCodes.length}
        onOpenOfflinePacks={() => selectTab('offline')}
      />

      <UpdateNotice />

      <MobileBottomNav activeTab={activeTab} onSelectTab={selectTab} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <UiLocaleProvider>
        <FavoritesProvider>
          <AudioDiagnosticsProvider>
            <VerbaApp />
          </AudioDiagnosticsProvider>
        </FavoritesProvider>
      </UiLocaleProvider>
    </ErrorBoundary>
  );
}
