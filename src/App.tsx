/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AccountPrivacyModal } from './components/AccountPrivacyModal';
import { HopeTheoryFooter } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterpreterView } from './components/InterpreterView';
import { LegalModal, type LegalDocKind } from './components/LegalModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickMicView } from './components/QuickMicView';
import { MobileBottomNav, TopBar, type AppTab } from './components/TopBar';
import { UpdateNotice } from './components/UpdateNotice';
import { useCloudAccount } from './hooks/useCloudAccount';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { CloudUserPreferences } from './lib/historyStore';
import { HAPTICS_STORAGE_KEY } from './utils/haptics';
import { swapLanguagePair, type ConversationTurn } from './utils/interpreterState';
import {
  detectDefaultLanguagePair,
  isSupportedLanguageCode,
  sanitizeVoicePreset,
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

const OfflinePacksView = lazy(() =>
  import('./components/OfflinePacksView').then((mod) => ({ default: mod.OfflinePacksView })),
);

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

  useEffect(() => {
    try {
      window.localStorage.setItem(VOICE_PRESET_KEY, voicePreset);
      window.localStorage.setItem(DELAY_PRESET_STORAGE_KEY, delayPreset);
      window.localStorage.setItem(HAPTICS_STORAGE_KEY, JSON.stringify(hapticsEnabled));
      window.localStorage.setItem(SAVE_HISTORY_KEY, JSON.stringify(saveHistory));
    } catch {
      // Ignore storage errors
    }
  }, [voicePreset, delayPreset, hapticsEnabled, saveHistory]);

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
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#070c16] text-[#0b1220] dark:text-slate-100 flex flex-col transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-[#d9ac48] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0b1220]"
      >
        Skip to content
      </a>
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        downloadedCount={downloadedCodes.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleThemeMode(prev))}
        user={user}
        authReady={authReady}
        signingIn={signingIn}
        onSignIn={() => void account.signIn()}
        onSignOut={() => void account.signOut()}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-10 outline-none"
      >
        {accountError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
          >
            <span>{accountError}</span>
            <button
              type="button"
              onClick={account.dismissAccountError}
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
            onSignIn={() => void account.signIn()}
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
            onToggleHaptics={handleToggleHaptics}
            onToggleFaceToFace={() => setFaceToFace((prev) => !prev)}
            onToggleOfflineMode={() => setOfflineMode((prev) => !prev)}
            onOpenOfflinePacks={() => setActiveTab('offline')}
            onDeleteTurn={account.deleteTurn}
            onClearHistory={account.clearHistory}
            hasMoreHistory={account.hasMoreHistory}
            loadingOlder={account.loadingOlder}
            onLoadOlderTurns={() => void account.loadOlderTurns()}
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
                changeLanguagePair('en', packTarget);
                setTurns((prev) => [
                  ...prev,
                  createTurn({
                    speaker: 'a',
                    sourceLang: 'en',
                    targetLang: packTarget,
                    sourceText: english,
                    translatedText: translated,
                    culturalNote: note || 'Offline pack',
                  }),
                ]);
                setActiveTab('interpret');
              }}
            />
          </Suspense>
        )}
      </main>

      <HopeTheoryFooter
        onOpenPrivacy={() => setLegalDoc('privacy')}
        onOpenTerms={() => setLegalDoc('terms')}
        onOpenDataControls={() => setPrivacyOpen(true)}
      />

      <LegalModal
        doc={legalDoc}
        onClose={() => setLegalDoc(null)}
        onSwitchDoc={setLegalDoc}
      />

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

      <OfflineIndicator
        isOnline={deviceOnline}
        downloadedCount={downloadedCodes.length}
        onOpenOfflinePacks={() => setActiveTab('offline')}
      />

      <UpdateNotice />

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
