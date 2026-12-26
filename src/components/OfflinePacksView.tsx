import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Plus,
  Search,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import { getLanguageByCode, languageLabel, textAttributes, type VoicePreset } from '../utils/languages';
import {
  calculatePackSizeKb,
  getDownloadedPackEntries,
  OFFLINE_LANGUAGE_PACKS,
  type OfflinePackCategory,
} from '../utils/offlinePacks';
import { PWAInstallButton } from './PWAInstallButton';

interface OfflinePacksViewProps {
  offlineMode: boolean;
  deviceOnline: boolean;
  downloadedCodes: string[];
  voicePreset: VoicePreset;
  onToggleOfflineMode: () => void;
  onDownloadPack: (langCode: string) => void;
  onRemovePack: (langCode: string) => void;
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
];

export function OfflinePacksView({
  offlineMode,
  deviceOnline,
  downloadedCodes,
  voicePreset,
  onToggleOfflineMode,
  onDownloadPack,
  onRemovePack,
  onUseOfflinePhrase,
}: OfflinePacksViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<OfflinePackCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => stopActiveTts, []);

  const downloadedSet = new Set(downloadedCodes);
  const totalDownloadedKb = OFFLINE_LANGUAGE_PACKS.filter((p) =>
    downloadedSet.has(p.langCode),
  ).reduce((sum, p) => sum + calculatePackSizeKb(p), 0);
  const totalDownloadedEntries = OFFLINE_LANGUAGE_PACKS.filter((p) =>
    downloadedSet.has(p.langCode),
  ).reduce((sum, p) => sum + p.entries.length, 0);

  const visibleEntries = getDownloadedPackEntries(
    downloadedCodes,
    selectedCategory,
    searchQuery,
  );

  const handlePlayOfflinePhrase = async (id: string, text: string, langCode: string) => {
    if (playingId === id) {
      stopActiveTts();
      return;
    }
    setPlayingId(id);
    setAudioError(null);
    try {
      await playTravelTts({
        text,
        bcp47: getLanguageByCode(langCode).bcp47,
        voice: voicePreset,
        preferOffline: offlineMode || !deviceOnline,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
    } finally {
      setPlayingId((current) => (current === id ? null : current));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Control Bar: Offline Translation Mode Toggle + Storage Summary */}
      <section
        aria-label="Offline mode controls"
        className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-colors"
      >
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Offline language packs
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Saved phrases for medical, emergency, transit, dining and hotel situations. They work with
            no signal. Free-form translation still needs the internet.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono pt-0.5">
            {downloadedCodes.length} {downloadedCodes.length === 1 ? 'pack' : 'packs'} ·{' '}
            {totalDownloadedEntries} phrases · {totalDownloadedKb} KB ·{' '}
            {deviceOnline ? 'Online' : 'Offline'}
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
            <span>{offlineMode ? 'Offline mode is on' : 'Use offline mode'}</span>
          </button>
        </div>
      </section>

      {audioError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
        >
          <span>{audioError}</span>
          <button
            type="button"
            onClick={() => setAudioError(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 2-Column Layout: Pack Downloader + Local Phrase Access */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Core Language Pack Downloader (5 cols) */}
        <section
          aria-label="Downloadable language packs"
          className="lg:col-span-5 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 transition-colors"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Language packs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add the languages you need before you travel.
            </p>
          </div>

          <div
            data-testid="offline-pack-list"
            className="divide-y divide-slate-100 dark:divide-slate-800"
          >
            {OFFLINE_LANGUAGE_PACKS.map((pack) => {
              const lang = getLanguageByCode(pack.langCode);
              const isDownloaded = downloadedSet.has(pack.langCode);
              const sizeKb = calculatePackSizeKb(pack);

              return (
                <div
                  key={pack.langCode}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {languageLabel(lang)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {pack.regionLabel}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {pack.entries.length} phrases · {sizeKb} KB · v{pack.version}
                    </p>
                  </div>

                  {isDownloaded ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 mr-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemovePack(pack.langCode)}
                        aria-label={`Remove ${lang.name} offline pack`}
                        className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDownloadPack(pack.langCode)}
                      aria-label={`Add ${lang.name} offline pack`}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#d9ac48] dark:text-[#0b1220]" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Downloaded Offline Phrases & Roadmap (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <section
            aria-label="Downloaded offline phrases"
            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 transition-colors"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Saved phrases
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search the packs you added, then play a phrase or show it on screen.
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
                placeholder="Search allergy, passport…"
                className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter offline phrases by category"
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#141f35] rounded-xl overflow-x-auto"
            >
              {OFFLINE_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-2 min-h-[44px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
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
              data-testid="offline-phrase-results"
              className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto"
              // Keyboard users need focus to scroll this list.
              tabIndex={0}
              role="region"
              aria-label="Phrase results"
            >
              {downloadedCodes.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Add a language pack to see its phrases here.
                </div>
              ) : visibleEntries.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No saved phrases match. Try another word or category.
                </div>
              ) : (
                visibleEntries.map((item) => (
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
                      {...textAttributes(item.langCode)}
                      className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug rtl:text-right"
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
                        onClick={() =>
                          void handlePlayOfflinePhrase(item.id, item.translated, item.langCode)
                        }
                        aria-label={`${playingId === item.id ? 'Stop' : 'Listen'}: “${item.english}” in ${item.langName}`}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{playingId === item.id ? 'Stop' : 'Listen'}</span>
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
                        aria-label={`Show in interpreter: “${item.english}”`}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Show in interpreter</span>
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
