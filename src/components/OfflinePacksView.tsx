import { useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  Download,
  HardDrive,
  Search,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { playTravelTts } from '../lib/audioBridge';
import {
  getLanguageByCode,
  getLanguageDirection,
  type VoicePreset,
} from '../utils/languages';
import {
  calculatePackBytes,
  formatBytesCompact,
  getDownloadedPackEntries,
  type OfflineLanguagePack,
  type OfflinePackCategory,
  type OfflinePackManifestItem,
} from '../utils/offlinePacks';
import { PWAInstallButton } from './PWAInstallButton';

interface OfflinePacksViewProps {
  offlineMode: boolean;
  deviceOnline: boolean;
  manifestPacks: OfflinePackManifestItem[];
  installedPacks: Record<string, OfflineLanguagePack>;
  downloadProgress: Record<string, number>;
  storageSummary: { usageBytes: number; quotaBytes: number } | null;
  loadingManifest: boolean;
  packError: string | null;
  voicePreset: VoicePreset;
  onToggleOfflineMode: () => void;
  onDownloadPack: (item: OfflinePackManifestItem) => Promise<void>;
  onRemovePack: (langCode: string) => Promise<void>;
  onClearPackError: () => void;
  onUseOfflinePhrase: (params: {
    targetLang: string;
    english: string;
    translated: string;
    note: string;
  }) => void;
}

const OFFLINE_CATEGORIES: { id: OfflinePackCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'medical', label: 'Medical' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'transit', label: 'Transit' },
  { id: 'dining', label: 'Dining' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'business', label: 'Business' },
];

export function OfflinePacksView({
  offlineMode,
  deviceOnline,
  manifestPacks,
  installedPacks,
  downloadProgress,
  storageSummary,
  loadingManifest,
  packError,
  voicePreset,
  onToggleOfflineMode,
  onDownloadPack,
  onRemovePack,
  onClearPackError,
  onUseOfflinePhrase,
}: OfflinePacksViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<OfflinePackCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const installedList = Object.values(installedPacks);
  const totalDownloadedBytes = installedList.reduce(
    (sum, pack) => sum + calculatePackBytes(pack),
    0,
  );
  const totalDownloadedEntries = installedList.reduce(
    (sum, pack) => sum + pack.entries.length,
    0,
  );

  const visibleEntries = getDownloadedPackEntries(
    installedPacks,
    selectedCategory,
    searchQuery,
  );

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % OFFLINE_CATEGORIES.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + OFFLINE_CATEGORIES.length) % OFFLINE_CATEGORIES.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = OFFLINE_CATEGORIES.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetCat = OFFLINE_CATEGORIES[nextIdx];
      if (targetCat) {
        setSelectedCategory(targetCat.id);
        tabRefs.current[nextIdx]?.focus();
      }
    }
  };

  const handlePlayOfflinePhrase = async (id: string, text: string, langCode: string) => {
    setPlayingId(id);
    setAudioError(null);
    try {
      const lang = getLanguageByCode(langCode);
      await playTravelTts({
        text,
        langCode: lang.code,
        bcp47: lang.bcp47,
        voice: voicePreset,
        preferOffline: offlineMode || !deviceOnline,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
    } finally {
      setPlayingId(null);
    }
  };

  const activeError = packError || audioError;

  return (
    <div className="space-y-6">
      <section
        aria-label="Offline mode controls"
        className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-colors"
      >
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Offline Translation & Language Packs
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Download language packs directly into your device’s local IndexedDB & Cache storage for
            instant medical, emergency, transit, and business phrases with zero signal.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {installedList.length} {installedList.length === 1 ? 'pack' : 'packs'} stored
            </span>
            <span aria-hidden="true">·</span>
            <span>{totalDownloadedEntries} phrases</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytesCompact(totalDownloadedBytes)} pack data</span>
            {storageSummary && storageSummary.quotaBytes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  {formatBytesCompact(storageSummary.usageBytes)} /{' '}
                  {formatBytesCompact(storageSummary.quotaBytes)} browser storage
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{deviceOnline ? 'Network online' : 'Device offline'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="button" showGuideFallback />
          <button
            type="button"
            onClick={onToggleOfflineMode}
            aria-pressed={offlineMode}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c59633] ${
              offlineMode
                ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                : 'bg-white dark:bg-[#141f35] text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
            }`}
          >
            {offlineMode ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
            <span>{offlineMode ? 'Offline Mode Active' : 'Enable Offline Mode'}</span>
          </button>
        </div>
      </section>

      {activeError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
        >
          <span>{activeError}</span>
          <button
            type="button"
            onClick={() => {
              onClearPackError();
              setAudioError(null);
            }}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Core Language Pack Downloader (5 cols) */}
        <section
          aria-label="Downloadable language packs"
          className="lg:col-span-5 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 transition-colors"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Language Packs ({manifestPacks.length} Languages)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Fetched on demand and persisted locally in IndexedDB + Cache API.
            </p>
          </div>

          <div
            data-testid="offline-pack-list"
            className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto pr-1"
          >
            {loadingManifest ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading language pack catalog...
              </div>
            ) : manifestPacks.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Connect online once to browse downloadable language packs.
              </div>
            ) : (
              manifestPacks.map((item) => {
                const lang = getLanguageByCode(item.langCode);
                const isDownloaded = Boolean(installedPacks[item.langCode]);
                const progress = downloadProgress[item.langCode];
                const isDownloading = typeof progress === 'number';

                return (
                  <div
                    key={item.langCode}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {lang.name} ({lang.nativeName})
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.regionLabel}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        {item.phraseCount} phrases · {formatBytesCompact(item.bytes)} · v
                        {item.version}
                      </p>
                      {isDownloading && (
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#c59633] transition-all duration-150 rounded-full"
                            style={{ width: `${Math.max(10, Math.round(progress * 100))}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {isDownloaded ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 mr-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Saved</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void onRemovePack(item.langCode)}
                          aria-label={`Remove ${lang.name} offline pack`}
                          className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isDownloading || !deviceOnline}
                        onClick={() => void onDownloadPack(item)}
                        aria-label={`Download ${lang.name} offline pack`}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5 text-[#d9ac48] dark:text-[#0b1220]" />
                        <span>
                          {isDownloading ? `${Math.round(progress * 100)}%` : 'Download'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Downloaded Offline Phrases & Capabilities (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <section
            aria-label="Downloaded offline phrases"
            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 transition-colors"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Saved Offline Reference
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Instant bidirectional phrase lookup and on-device Web Speech playback — zero
                internet required.
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="offline-phrase-search" className="sr-only">
                Search downloaded offline phrases
              </label>
              <input
                id="offline-phrase-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search allergy, ambulance, passport, platform, meeting..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              />
            </div>

            <div
              role="tablist"
              aria-label="Filter offline phrases by category"
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#141f35] rounded-xl overflow-x-auto"
            >
              {OFFLINE_CATEGORIES.map((cat, idx) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    id={`offline-tab-${cat.id}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls="offline-phrase-tabpanel"
                    onClick={() => setSelectedCategory(cat.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c59633] ${
                      active
                        ? 'bg-white dark:bg-[#0b1220] text-slate-900 dark:text-[#d9ac48] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div
              id="offline-phrase-tabpanel"
              role="tabpanel"
              aria-labelledby={`offline-tab-${selectedCategory}`}
              data-testid="offline-phrase-results"
              className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto"
            >
              {installedList.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No offline language packs installed yet. Download any language on the left to
                  enable offline search, two-pack pivoting, and One-Tap phrases.
                </div>
              ) : visibleEntries.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No downloaded phrases match your current search or category filter.
                </div>
              ) : (
                visibleEntries.map((item) => {
                  const langInfo = getLanguageByCode(item.langCode);
                  return (
                    <article key={item.id} className="py-4 space-y-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="capitalize font-medium text-slate-800 dark:text-slate-200">
                          {item.category}
                        </span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>
                          English → {item.langName} ({item.nativeName})
                        </span>
                      </div>

                      <p
                        dir={getLanguageDirection(item.langCode)}
                        lang={langInfo.bcp47}
                        className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug"
                      >
                        {item.translated}
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{item.english}</p>
                      {item.pronunciation && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.pronunciation}
                        </p>
                      )}
                      {item.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-400">{item.note}</p>
                      )}

                      <div className="pt-1 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={playingId === item.id}
                          onClick={() =>
                            void handlePlayOfflinePhrase(item.id, item.translated, item.langCode)
                          }
                          aria-label={`Speak offline translation for "${item.english}"`}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{playingId === item.id ? 'Speaking...' : 'Listen'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUseOfflinePhrase({
                              targetLang: item.langCode,
                              english: item.english,
                              translated: item.translated,
                              note: [item.pronunciation, item.note].filter(Boolean).join(' · '),
                            })
                          }
                          aria-label={`Show "${item.english}" in Dual-View interpreter`}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Show in Interpreter</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>

          <section
            aria-label="Offline capabilities note"
            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2 transition-colors"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              How Offline Mode Works
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Downloaded language packs are stored locally via IndexedDB & Cache API and enable
              instant keyword search, bidirectional lookup, two-pack pivoting (e.g., Spanish ↔
              Japanese), Dual-View display, and browser Web Speech playback without internet. Live
              free-form speech-to-speech interpretation resumes automatically when you reconnect.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
