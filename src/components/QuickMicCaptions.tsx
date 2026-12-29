import { ArrowRight, Maximize2, Star, Volume2 } from 'lucide-react';
import { useFavorites } from '../contexts/FavoritesContext';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, textAttributes, type TravelLanguage } from '../utils/languages';
import { LanguageFlag } from './OpenSourceMedia';
import type { ShowCardPayload } from './ShowCardModal';

interface QuickMicCaptionsProps {
  recentTurns: ConversationTurn[];
  draftInput: string;
  draftOutput: string;
  draftSourceLang: TravelLanguage;
  draftTargetLang: TravelLanguage;
  replayingTurnId: string | null;
  onReplayTurn: (turn: ConversationTurn) => void;
  onShowCard?: (card: ShowCardPayload) => void;
  onOpenInterpret: () => void;
  onOpenOfflinePacks: () => void;
}

export function QuickMicCaptions({
  recentTurns,
  draftInput,
  draftOutput,
  draftSourceLang,
  draftTargetLang,
  replayingTurnId,
  onReplayTurn,
  onShowCard,
  onOpenInterpret,
  onOpenOfflinePacks,
}: QuickMicCaptionsProps) {
  const { t } = useUiLocale();
  const { isFavorited, toggleFavorite } = useFavorites();
  const visibleCaptions = recentTurns.slice(-3);
  const hasLiveCaption = Boolean(draftInput || draftOutput || visibleCaptions.length > 0);

  return (
    <div className="w-full border-t border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6]/45 dark:bg-[#10100F]">
      {hasLiveCaption ? (
        <div
          data-testid="speak-bilingual-captions"
          className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27]"
        >
          {visibleCaptions.map((turn) => {
            const turnSrc = getLanguageByCode(turn.sourceLang);
            const turnTgt = getLanguageByCode(turn.targetLang);
            const isSpeakerB = turn.speaker === 'b';
            const isReplaying = replayingTurnId === turn.id;
            const starred = isFavorited(turn);
            return (
              <article
                key={turn.id}
                className={`w-full px-4 sm:px-6 py-4 transition-colors ${
                  isSpeakerB
                    ? 'bg-[#FAFAF7] dark:bg-[#171715]'
                    : 'bg-[#FAFAF7]/70 dark:bg-[#141413]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                  <span
                    className={`font-mono font-medium inline-flex items-center gap-1.5 ${
                      isSpeakerB
                        ? 'text-[#C42E15] dark:text-[#FF6B4F]'
                        : 'text-[#595751] dark:text-[#A3A19A]'
                    }`}
                  >
                    <LanguageFlag code={turnSrc.code} size="xs" />
                    <span>{turnSrc.name}</span>
                    <span aria-hidden="true" className="opacity-60">
                      →
                    </span>
                    <LanguageFlag code={turnTgt.code} size="xs" />
                    <span>{turnTgt.name}</span>
                    {turn.tone && (
                      <span className="text-[#595751] dark:text-[#A3A19A] font-normal">
                        / {turn.tone === 'casual' ? t.toneSpeed.casual : t.toneSpeed.polite}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono tabular-nums text-[#595751] dark:text-[#A3A19A] mr-1">
                      {turn.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        toggleFavorite({
                          sourceLang: turn.sourceLang,
                          targetLang: turn.targetLang,
                          sourceText: turn.sourceText,
                          translatedText: turn.translatedText,
                          pronunciation: turn.pronunciation,
                          culturalNote: turn.culturalNote,
                          tone: turn.tone,
                        })
                      }
                      aria-pressed={starred}
                      aria-label={starred ? t.phrasebook.removeStar : t.speak.star}
                      data-testid="star-turn-btn"
                      className={`min-h-[38px] min-w-[38px] px-2 rounded-[2px] border inline-flex items-center justify-center transition-colors cursor-pointer ${
                        starred
                          ? 'border-[#B45309] dark:border-[#E5A00D] bg-[#B45309]/10 text-[#92400E] dark:text-[#FBBF24]'
                          : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#1A1A18] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] text-[#595751] dark:text-[#A3A19A]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
                    </button>
                    {onShowCard && (
                      <button
                        type="button"
                        onClick={() =>
                          onShowCard({
                            sourceLang: turn.sourceLang,
                            targetLang: turn.targetLang,
                            sourceText: turn.sourceText,
                            translatedText: turn.translatedText,
                            pronunciation: turn.pronunciation,
                            culturalNote: turn.culturalNote,
                          })
                        }
                        aria-label={t.showCard.openCard}
                        data-testid="caption-show-card-btn"
                        className="min-h-[38px] min-w-[38px] px-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#1A1A18] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] text-[#111110] dark:text-[#F3F2EE] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onReplayTurn(turn)}
                      aria-label={
                        isReplaying
                          ? t.interpret.stopAudio
                          : `${t.speak.replay}: ${turnTgt.name}`
                      }
                      className={`min-h-[38px] px-3 rounded-[2px] border inline-flex items-center gap-1.5 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                        isReplaying
                          ? 'border-[#D9381E] bg-[#D9381E] text-white'
                          : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#1A1A18] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] text-[#111110] dark:text-[#F3F2EE]'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isReplaying ? t.speak.stop : t.speak.replay}</span>
                    </button>
                  </div>
                </div>
                <p
                  {...textAttributes(turn.targetLang)}
                  className="font-display text-base sm:text-lg font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug rtl:text-right"
                >
                  {turn.translatedText}
                </p>
                {turn.pronunciation && (
                  <p className="text-xs text-[#111110] dark:text-[#D5D3CB] mt-1 font-mono">
                    <span className="text-[#595751] dark:text-[#A3A19A] mr-1.5">{t.speak.pronunciationLabel}</span>
                    <span>{turn.pronunciation}</span>
                  </p>
                )}
                <p
                  {...textAttributes(turn.sourceLang)}
                  className="text-xs sm:text-sm text-[#595751] dark:text-[#A3A19A] leading-relaxed mt-1 rtl:text-right"
                >
                  {turn.sourceText}
                </p>
                {turn.culturalNote && (
                  <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-1">{turn.culturalNote}</p>
                )}
              </article>
            );
          })}

          {(draftInput || draftOutput) && (
            <div className="w-full bg-[#FAFAF7] dark:bg-[#171715] px-4 sm:px-6 py-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-medium text-[#C42E15] dark:text-[#FF6B4F]">
                <LanguageFlag code={draftSourceLang.code} size="xs" />
                <span>{draftSourceLang.name}</span>
                <span aria-hidden="true">→</span>
                <LanguageFlag code={draftTargetLang.code} size="xs" />
                <span>
                  {draftTargetLang.name} · {t.speak.liveTag}
                </span>
              </div>
              {draftInput && (
                <p
                  {...textAttributes(draftSourceLang.code)}
                  className="text-sm text-[#595751] dark:text-[#A3A19A] leading-relaxed rtl:text-right"
                >
                  {draftInput}
                </p>
              )}
              {draftOutput && (
                <p
                  {...textAttributes(draftTargetLang.code)}
                  className="font-display text-base sm:text-lg font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug rtl:text-right"
                >
                  {draftOutput}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 text-xs text-[#595751] dark:text-[#A3A19A]">
            <span className="font-mono tabular-nums">
              {recentTurns.length}{' '}
              {recentTurns.length === 1 ? t.speak.turnSingular : t.speak.turnPlural}{' '}
              {t.speak.inThisConversation}
            </span>
            <button
              type="button"
              onClick={onOpenInterpret}
              className="min-h-[40px] px-2 font-semibold text-[#111110] dark:text-[#F3F2EE] hover:text-[#D9381E] dark:hover:text-[#F04E32] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{t.speak.openFullTranscript}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-5 px-4 py-2 text-xs text-[#595751] dark:text-[#A3A19A]">
          <button
            type="button"
            onClick={onOpenInterpret}
            className="min-h-[40px] px-2 inline-flex items-center gap-1.5 font-medium hover:text-[#111110] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <span>{t.speak.fullInterpreter}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <span aria-hidden="true" className="text-[#C5C2B9] dark:text-[#3A3A36]">
            /
          </span>
          <button
            type="button"
            onClick={onOpenOfflinePacks}
            className="min-h-[40px] px-2 inline-flex items-center gap-1.5 font-medium hover:text-[#111110] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <span>{t.speak.offlinePacks}</span>
          </button>
        </div>
      )}
    </div>
  );
}
