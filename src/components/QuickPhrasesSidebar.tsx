import { ArrowUpRight, Maximize2, Square, Star, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFavorites } from '../contexts/FavoritesContext';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import { exportFavoritesFile, formatFavoritesExport } from '../utils/exportTranscript';
import {
  getLanguageByCode,
  textAttributes,
  type ConversationTone,
  type PlaybackRate,
  type TravelLanguage,
  type VoicePreset,
} from '../utils/languages';
import type { DynamicQuickPhrase } from '../utils/offlinePacks';
import { ExportFormatMenu } from './ExportFormatMenu';
import { LanguageFlag } from './OpenSourceMedia';
import type { ShowCardPayload } from './ShowCardModal';

export interface InsertablePhrase {
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  culturalNote?: string;
  tone?: ConversationTone;
}

interface QuickPhrasesSidebarProps {
  langA: TravelLanguage;
  langB: TravelLanguage;
  voicePreset: VoicePreset;
  playbackRate: PlaybackRate;
  preferOffline: boolean;
  quickPhrases: DynamicQuickPhrase[];
  onTapPhrase: (phrase: InsertablePhrase) => void;
  onShowCard?: (card: ShowCardPayload) => void;
}

export function QuickPhrasesSidebar({
  langA,
  langB,
  voicePreset,
  playbackRate,
  preferOffline,
  quickPhrases,
  onTapPhrase,
  onShowCard,
}: QuickPhrasesSidebarProps) {
  const { t } = useUiLocale();
  const { favorites, removeFavorite } = useFavorites();
  const [activeTab, setActiveTab] = useState<'ready' | 'starred'>('ready');
  const [playingFavId, setPlayingFavId] = useState<string | null>(null);

  useEffect(() => () => stopActiveTts(), []);

  const handlePlayFavorite = async (id: string, text: string, targetLang: string) => {
    if (playingFavId === id) {
      stopActiveTts();
      setPlayingFavId(null);
      return;
    }
    setPlayingFavId(id);
    try {
      await playTravelTts({
        text,
        bcp47: getLanguageByCode(targetLang).bcp47,
        voice: voicePreset,
        preferOffline,
        playbackRate,
      });
    } catch {
      // Ignore playback interruption errors
    } finally {
      setPlayingFavId((current) => (current === id ? null : current));
    }
  };

  return (
    <aside
      aria-label="Phrasebook console"
      className="lg:col-span-4 bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] transition-colors"
    >
      {/* 2-Tab Flush Selector */}
      <div
        role="tablist"
        aria-label="Phrasebook sections"
        className="grid grid-cols-2 border-b border-[#D1CEC6] dark:border-[#2A2A27] divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] bg-[#E5E2DB]/35 dark:bg-[#111110]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ready'}
          data-testid="phrasebook-tab-ready"
          onClick={() => setActiveTab('ready')}
          className={`relative min-h-[44px] px-3 py-2.5 text-[11px] font-mono font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
            activeTab === 'ready'
              ? 'bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE]'
              : 'text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
          }`}
        >
          <span>{t.phrasebook.readyMadeTab}</span>
          {activeTab === 'ready' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-[#D9381E] dark:bg-[#F04E32]"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'starred'}
          data-testid="phrasebook-tab-starred"
          onClick={() => setActiveTab('starred')}
          className={`relative min-h-[44px] px-3 py-2.5 text-[11px] font-mono font-semibold uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === 'starred'
              ? 'bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE]'
              : 'text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
          }`}
        >
          <Star
            className={`w-3 h-3 ${
              favorites.length > 0
                ? 'text-[#B45309] dark:text-[#FBBF24] fill-current'
                : 'text-current'
            }`}
          />
          <span>
            {t.phrasebook.starredTab} ({favorites.length})
          </span>
          {activeTab === 'starred' && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-[#D9381E] dark:bg-[#F04E32]"
            />
          )}
        </button>
      </div>

      {/* Subheader */}
      <div className="px-4 py-2.5 border-b border-[#D1CEC6] dark:border-[#2A2A27] text-[11px] text-[#595751] dark:text-[#A3A19A]">
        {activeTab === 'ready' ? (
          <p className="inline-flex flex-wrap items-center gap-1.5">
            <LanguageFlag code={langA.code} size="xs" />
            <span className="font-medium text-[#111110] dark:text-[#F3F2EE]">{langA.name}</span>
            <span aria-hidden="true">→</span>
            <LanguageFlag code={langB.code} size="xs" />
            <span className="font-medium text-[#111110] dark:text-[#F3F2EE]">{langB.name}</span>
            <span aria-hidden="true">·</span>
            <span>{t.phrasebook.tapToInsert}</span>
          </p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate">{t.phrasebook.starredSubtitle}</p>
            {favorites.length > 0 && (
              <div className="border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] bg-[#FAFAF7] dark:bg-[#191917] shrink-0">
                <ExportFormatMenu
                  compact
                  testId="export-starred-trigger"
                  onSelectFormat={(format) => exportFavoritesFile(favorites, format)}
                  onCopyMarkdown={() => {
                    void navigator.clipboard?.writeText(formatFavoritesExport(favorites, 'md').content);
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'ready' ? (
        <div className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27]">
          {quickPhrases.map((phrase, idx) => (
            <button
              key={phrase.id}
              type="button"
              onClick={() => onTapPhrase(phrase)}
              className="group w-full text-left px-4 py-3.5 hover:bg-[#ECEAE3]/70 dark:hover:bg-[#191917] transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
            >
              <div className="min-w-0 space-y-1">
                <p
                  {...textAttributes(phrase.sourceLang)}
                  className="text-sm font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug"
                >
                  <span className="font-mono text-[10px] text-[#595751] dark:text-[#A3A19A] mr-2 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {phrase.sourceText}
                </p>
                <p
                  {...textAttributes(phrase.targetLang)}
                  className="text-xs text-[#595751] dark:text-[#A3A19A] leading-relaxed pl-6"
                >
                  {phrase.translatedText}
                </p>
                {phrase.pronunciation && (
                  <p className="text-[11px] font-mono text-[#595751] dark:text-[#A3A19A] pl-6">
                    {phrase.pronunciation}
                  </p>
                )}
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-1 text-[#787670] group-hover:text-[#D9381E] dark:group-hover:text-[#F04E32] transition-colors" />
            </button>
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="px-5 py-10 text-center space-y-2">
          <div className="w-9 h-9 mx-auto rounded-[2px] bg-[#E5E2DB] dark:bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-center text-[#787670]">
            <Star className="w-4 h-4" />
          </div>
          <p className="text-sm font-semibold text-[#111110] dark:text-[#F3F2EE]">
            {t.phrasebook.emptyStarredTitle}
          </p>
          <p className="text-xs text-[#595751] dark:text-[#A3A19A] leading-relaxed">
            {t.phrasebook.emptyStarredBody}
          </p>
        </div>
      ) : (
        <div
          data-testid="starred-phrasebook-list"
          className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27] max-h-[460px] overflow-y-auto"
        >
          {favorites.map((fav) => {
            const fromLang = getLanguageByCode(fav.sourceLang);
            const toLang = getLanguageByCode(fav.targetLang);
            const isPlaying = playingFavId === fav.id;

            return (
              <div key={fav.id} className="px-4 py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.08em] text-[#595751] dark:text-[#A3A19A]">
                  <span className="inline-flex items-center gap-1.5">
                    <LanguageFlag code={fromLang.code} size="xs" />
                    <span>{fromLang.name}</span>
                    <span aria-hidden="true">→</span>
                    <LanguageFlag code={toLang.code} size="xs" />
                    <span>{toLang.name}</span>
                  </span>
                  {fav.tone && (
                    <span className="px-1.5 py-0.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27]">
                      {fav.tone === 'casual' ? t.toneSpeed.casual : t.toneSpeed.polite}
                    </span>
                  )}
                </div>

                <p
                  {...textAttributes(fav.targetLang)}
                  className="font-display text-sm font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug rtl:text-right"
                >
                  {fav.translatedText}
                </p>

                {fav.pronunciation && (
                  <p className="text-[11px] font-mono text-[#D9381E] dark:text-[#F04E32]">
                    {fav.pronunciation}
                  </p>
                )}

                <p
                  {...textAttributes(fav.sourceLang)}
                  className="text-xs text-[#595751] dark:text-[#A3A19A] rtl:text-right"
                >
                  {fav.sourceText}
                </p>

                <div className="pt-1 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handlePlayFavorite(fav.id, fav.translatedText, fav.targetLang)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isPlaying
                        ? 'bg-[#D9381E] dark:bg-[#F04E32] border-[#D9381E] dark:border-[#F04E32] text-white'
                        : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                    }`}
                  >
                    {isPlaying ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlaying ? t.speak.stop : t.phrasebook.playPhrase}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onTapPhrase({
                        sourceLang: fav.sourceLang,
                        targetLang: fav.targetLang,
                        sourceText: fav.sourceText,
                        translatedText: fav.translatedText,
                        pronunciation: fav.pronunciation,
                        culturalNote: fav.culturalNote,
                        tone: fav.tone,
                      })
                    }
                    className="min-h-[34px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>{t.phrasebook.insertPhrase}</span>
                  </button>

                  {onShowCard && (
                    <button
                      type="button"
                      onClick={() =>
                        onShowCard({
                          sourceLang: fav.sourceLang,
                          targetLang: fav.targetLang,
                          sourceText: fav.sourceText,
                          translatedText: fav.translatedText,
                          pronunciation: fav.pronunciation,
                          culturalNote: fav.culturalNote,
                        })
                      }
                      aria-label={t.showCard.openCard}
                      className="min-h-[34px] min-w-[34px] px-2 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFavorite(fav.id)}
                    aria-label={t.phrasebook.removeStar}
                    className="ms-auto min-h-[34px] min-w-[34px] px-2 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#595751] dark:text-[#A3A19A] hover:bg-[#FEF2F2] dark:hover:bg-[#251212] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
