import { useEffect, useState } from 'react';
import { ArrowUpRight, Maximize2, Search, Square, Volume2, Wifi, WifiOff } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { EDITORIAL_PHOTOS } from '../data/openSourceAssets';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import {
  getLanguageByCode,
  textAttributes,
  type PlaybackRate,
  type VoicePreset,
} from '../utils/languages';
import {
  calculatePackSizeKb,
  getDownloadedPackEntries,
  OFFLINE_LANGUAGE_PACKS,
  type OfflinePackCategory,
} from '../utils/offlinePacks';
import { OfflinePackCatalog } from './OfflinePackCatalog';
import { LanguageFlag, OpenSourcePhotoFrame } from './OpenSourceMedia';
import { PWAInstallButton } from './PWAInstallButton';
import type { ShowCardPayload } from './ShowCardModal';

interface OfflinePacksViewProps {
  offlineMode: boolean;
  deviceOnline: boolean;
  downloadedCodes: string[];
  voicePreset: VoicePreset;
  playbackRate?: PlaybackRate;
  onToggleOfflineMode: () => void;
  onDownloadPack: (langCode: string) => void;
  onRemovePack: (langCode: string) => void;
  onShowCard?: (card: ShowCardPayload) => void;
  onUseOfflinePhrase: (params: {
    targetLang: string;
    english: string;
    translated: string;
    pronunciation?: string;
    note: string;
  }) => void;
}

const OFFLINE_CATEGORY_IDS: (OfflinePackCategory | 'all')[] = [
  'all',
  'medical',
  'emergency',
  'transit',
  'dining',
  'hotel',
];

export function OfflinePacksView({
  offlineMode,
  deviceOnline,
  downloadedCodes,
  voicePreset,
  playbackRate = 1,
  onToggleOfflineMode,
  onDownloadPack,
  onRemovePack,
  onShowCard,
  onUseOfflinePhrase,
}: OfflinePacksViewProps) {
  const { t } = useUiLocale();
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
      setPlayingId(null);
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
        playbackRate,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
    } finally {
      setPlayingId((current) => (current === id ? null : current));
    }
  };

  return (
    <div className="space-y-5">
      {/* Split Editorial Studio Header + Aviation Reference Frame */}
      <section
        aria-label="Offline mode controls"
        className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] transition-colors"
      >
        <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#111110] dark:text-[#F3F2EE]">
              {t.offline.title}
            </h1>
            <p className="text-sm text-[#595751] dark:text-[#A3A19A] max-w-2xl leading-relaxed">
              {t.offline.subtitle}
            </p>
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] tabular-nums text-[#595751] dark:text-[#9A9891] pt-1">
              {downloadedCodes.length} {downloadedCodes.length === 1 ? 'pack' : 'packs'} ·{' '}
              {totalDownloadedEntries} phrases · {totalDownloadedKb} KB ·{' '}
              {deviceOnline ? t.interpret.online : t.interpret.offlineMode}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton variant="button" showGuideFallback />
            <button
              type="button"
              onClick={onToggleOfflineMode}
              aria-pressed={offlineMode}
              className={`min-h-[44px] px-4 py-2.5 rounded-[2px] text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9381E] ${
                offlineMode
                  ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] border-[#111110] dark:border-[#F3F2EE]'
                  : 'bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] border-[#D1CEC6] dark:border-[#2A2A27] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
              }`}
            >
              {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{offlineMode ? t.offline.offlineOn : t.offline.useOfflineMode}</span>
            </button>
          </div>
        </div>

        <OpenSourcePhotoFrame
          photo={EDITORIAL_PHOTOS.aviation}
          className="lg:col-span-4 min-h-[168px] lg:min-h-full"
        >
          <div className="absolute bottom-3 left-4 right-4 text-white">
            <p className="text-xs font-mono uppercase tracking-[0.08em] leading-tight">
              {EDITORIAL_PHOTOS.aviation.location}
            </p>
            <p className="text-[11px] text-white/80 mt-0.5 truncate">
              {EDITORIAL_PHOTOS.aviation.title}
            </p>
          </div>
        </OpenSourcePhotoFrame>
      </section>

      {audioError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[2px] bg-[#FEF2F2] dark:bg-[#251212] border border-[#DC2626]/40 text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-center justify-between gap-4"
        >
          <span>{audioError}</span>
          <button
            type="button"
            onClick={() => setAudioError(null)}
            className="text-xs font-semibold uppercase tracking-[0.06em] underline shrink-0 cursor-pointer"
          >
            {t.nav.dismiss}
          </button>
        </div>
      )}

      {/* Main 2-Column Layout: Regional Pack Catalog + Local Phrase Index */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <OfflinePackCatalog
          downloadedSet={downloadedSet}
          onDownloadPack={onDownloadPack}
          onRemovePack={onRemovePack}
        />

        <div className="lg:col-span-7">
          <section
            aria-label="Downloaded offline phrases"
            className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden transition-colors"
          >
            <div className="px-5 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/35 dark:bg-[#111110]">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#111110] dark:text-[#F3F2EE]">
                {t.offline.savedPhrasesTitle}
              </h2>
              <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-0.5">
                {t.offline.savedPhrasesSubtitle}
              </p>
            </div>

            <div className="p-5 space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-[#787670] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="offline-phrase-search" className="sr-only">
                  Search downloaded offline phrases
                </label>
                <input
                  id="offline-phrase-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.offline.searchPlaceholder}
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 bg-[#E5E2DB]/50 dark:bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] text-sm text-[#111110] dark:text-[#F3F2EE] placeholder:text-[#787670] focus:outline-none focus:ring-2 focus:ring-[#D9381E]"
                />
              </div>

              <div
                role="group"
                aria-label="Filter offline phrases by category"
                className="grid grid-cols-3 sm:grid-cols-6 border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden bg-[#E5E2DB]/40 dark:bg-[#111110]"
              >
                {OFFLINE_CATEGORY_IDS.map((catId, idx) => {
                  const active = selectedCategory === catId;
                  return (
                    <button
                      key={catId}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(catId)}
                      className={`px-2 py-2 min-h-[40px] text-[11px] font-mono uppercase tracking-[0.06em] font-semibold text-center whitespace-nowrap transition-colors cursor-pointer ${
                        idx % 3 !== 0 ? 'border-l border-[#D1CEC6] dark:border-[#2A2A27]' : ''
                      } ${
                        idx >= 3 ? 'border-t sm:border-t-0 sm:border-l border-[#D1CEC6] dark:border-[#2A2A27]' : ''
                      } ${
                        active
                          ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110]'
                          : 'text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
                      }`}
                    >
                      {t.offline.categories[catId]}
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="offline-phrase-results"
                className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27] max-h-[480px] overflow-y-auto"
                tabIndex={0}
                role="region"
                aria-label="Phrase results"
              >
                {downloadedCodes.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#595751] dark:text-[#A3A19A]">
                    {t.offline.noPacksMessage}
                  </div>
                ) : visibleEntries.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#595751] dark:text-[#A3A19A]">
                    {t.offline.noMatchesMessage}
                  </div>
                ) : (
                  visibleEntries.map((item) => (
                    <article key={item.id} className="py-4 space-y-2">
                      <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#595751] dark:text-[#A3A19A] flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                          {t.offline.categories[item.category]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 normal-case tracking-normal font-sans">
                          <LanguageFlag code="en" size="xs" />
                          <span>English</span>
                          <span aria-hidden="true">→</span>
                          <LanguageFlag code={item.langCode} size="xs" />
                          <span>
                            {item.langName} ({item.nativeName})
                          </span>
                        </span>
                      </div>

                      <p
                        {...textAttributes(item.langCode)}
                        className="font-display text-lg font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug rtl:text-right"
                      >
                        {item.translated}
                      </p>
                      <p className="text-sm text-[#595751] dark:text-[#A3A19A]">{item.english}</p>
                      {item.pronunciation && (
                        <p className="text-xs font-mono text-[#D9381E] dark:text-[#F04E32]">
                          {item.pronunciation}
                        </p>
                      )}
                      {item.note && (
                        <p className="text-xs text-[#595751] dark:text-[#9A9891]">{item.note}</p>
                      )}

                      <div className="pt-1 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handlePlayOfflinePhrase(item.id, item.translated, item.langCode)
                          }
                          aria-label={`${playingId === item.id ? 'Stop' : 'Listen'}: “${item.english}” in ${item.langName}`}
                          className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            playingId === item.id
                              ? 'bg-[#D9381E] dark:bg-[#F04E32] border-[#D9381E] dark:border-[#F04E32] text-white'
                              : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                          }`}
                        >
                          {playingId === item.id ? (
                            <Square className="w-3 h-3 fill-current" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {playingId === item.id ? t.speak.stop : t.interpret.listen}
                          </span>
                        </button>

                        {onShowCard && (
                          <button
                            type="button"
                            data-testid="offline-show-card-btn"
                            onClick={() =>
                              onShowCard({
                                sourceLang: 'en',
                                targetLang: item.langCode,
                                sourceText: item.english,
                                translatedText: item.translated,
                                pronunciation: item.pronunciation,
                                culturalNote: item.note,
                              })
                            }
                            aria-label={`${t.showCard.openCard}: “${item.english}”`}
                            className="min-h-[38px] px-3 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Maximize2 className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
                            <span>{t.showCard.openCard}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onUseOfflinePhrase({
                              targetLang: item.langCode,
                              english: item.english,
                              translated: item.translated,
                              pronunciation: item.pronunciation,
                              note: item.note || '',
                            })
                          }
                          aria-label={`Show in interpreter: “${item.english}”`}
                          className="min-h-[38px] px-3 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>{t.offline.showInInterpreter}</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
