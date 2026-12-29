import { ArrowLeftRight, Check, Copy, History, Maximize2, MessageSquareText, Send, Square, Star, Trash2, Volume2 } from 'lucide-react';
import type { FormEvent, RefObject } from 'react';
import { useFavorites } from '../contexts/FavoritesContext';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { ConversationTurn, SpeakerSide } from '../utils/interpreterState';
import { getLanguageByCode, textAttributes, type TravelLanguage } from '../utils/languages';
import { isApproximateTurn } from '../utils/turns';
import { LanguageFlag } from './OpenSourceMedia';
import type { ShowCardPayload } from './ShowCardModal';
import { SoundWaveVisualizer } from './SoundWaveVisualizer';

export type TypedSpeakerMode = SpeakerSide | 'auto';

interface ConversationFeedProps {
  turns: ConversationTurn[];
  langA: TravelLanguage;
  langB: TravelLanguage;
  effectiveOffline: boolean;
  playingTurnId: string | null;
  copiedTurnId: string | null;
  flippingTurnId: string | null;
  hasMoreHistory?: boolean;
  loadingOlder?: boolean;
  hapticPulseKey: number;
  typedText: string;
  typedSpeaker: TypedSpeakerMode;
  isTranslatingText: boolean;
  feedEndRef: RefObject<HTMLDivElement | null>;
  onChangeTypedText: (value: string) => void;
  onChangeTypedSpeaker: (mode: TypedSpeakerMode) => void;
  onSubmitTyped: (e?: FormEvent) => void;
  onPlayTurn: (turn: ConversationTurn) => void;
  onCopyTurn: (turn: ConversationTurn) => void;
  onFlipTurn?: (turn: ConversationTurn) => void;
  onShowCard?: (card: ShowCardPayload) => void;
  onDeleteTurn?: (turn: ConversationTurn) => void;
  onLoadOlderTurns?: () => void;
}

export function ConversationFeed({
  turns, langA, langB, effectiveOffline, playingTurnId, copiedTurnId, flippingTurnId,
  hasMoreHistory = false, loadingOlder = false, hapticPulseKey, typedText, typedSpeaker,
  isTranslatingText, feedEndRef, onChangeTypedText, onChangeTypedSpeaker, onSubmitTyped,
  onPlayTurn, onCopyTurn, onFlipTurn, onShowCard, onDeleteTurn, onLoadOlderTurns,
}: ConversationFeedProps) {
  const { t } = useUiLocale();
  const { isFavorited, toggleFavorite } = useFavorites();

  return (
    <section
      aria-label="Conversation transcript"
      className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden transition-colors"
    >
      {/* Transcript Header */}
      <div className="px-5 py-3 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-2 bg-[#E5E2DB]/35 dark:bg-[#111110]">
        <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#111110] dark:text-[#F3F2EE]">
          {t.interpret.liveConversation}
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-[#595751] dark:text-[#A3A19A]">
          {turns.length} {turns.length === 1 ? t.speak.turnSingular : t.speak.turnPlural}
        </span>
      </div>

      {/* Transcript Ledger */}
      <div
        data-testid="conversation-feed"
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27] max-h-[460px] overflow-y-auto px-5"
      >
        {hasMoreHistory && onLoadOlderTurns && (
          <div className="py-3 flex justify-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={onLoadOlderTurns}
              className="min-h-[40px] px-4 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>{loadingOlder ? t.interpret.loadingEarlier : t.interpret.loadEarlier}</span>
            </button>
          </div>
        )}

        {turns.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-2">
            <div className="w-9 h-9 rounded-[2px] bg-[#E5E2DB] dark:bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-center text-[#595751] dark:text-[#A3A19A]">
              <MessageSquareText className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-semibold text-[#111110] dark:text-[#F3F2EE]">
              {t.interpret.emptyTitle}
            </p>
            <p className="text-xs text-[#595751] dark:text-[#A3A19A] max-w-xs leading-relaxed">
              {t.interpret.emptySubtitle}
            </p>
          </div>
        ) : (
          turns.map((turn, idx) => {
            const fromLang = getLanguageByCode(turn.sourceLang);
            const toLang = getLanguageByCode(turn.targetLang);
            const isPlayingThis = playingTurnId === turn.id;
            const isFlippingThis = flippingTurnId === turn.id;
            const starred = isFavorited(turn);
            const entryIndex = String(idx + 1).padStart(2, '0');

            return (
              <article key={turn.id} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#595751] dark:text-[#A3A19A]">
                  <span className="font-mono uppercase tracking-[0.06em] inline-flex items-center gap-1.5">
                    <span className="text-[#595751] dark:text-[#A3A19A] tabular-nums">
                      {entryIndex}
                    </span>
                    <span aria-hidden="true" className="text-[#D1CEC6] dark:text-[#2A2A27]">
                      |
                    </span>
                    <LanguageFlag code={fromLang.code} size="xs" />
                    <span className="text-[#111110] dark:text-[#F3F2EE] font-medium">
                      {fromLang.name}
                    </span>
                    <span aria-hidden="true">→</span>
                    <LanguageFlag code={toLang.code} size="xs" />
                    <span className="text-[#111110] dark:text-[#F3F2EE] font-medium">
                      {toLang.name}
                    </span>
                  </span>

                  <div className="inline-flex items-center gap-2 shrink-0">
                    {turn.tone && (
                      <span className="px-1.5 py-0.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] text-[10px] font-mono uppercase tracking-[0.08em] text-[#595751] dark:text-[#A3A19A]">
                        {turn.tone === 'casual' ? t.toneSpeed.casual : t.toneSpeed.polite}
                      </span>
                    )}
                    <span className="font-mono tabular-nums">{turn.timestamp}</span>
                  </div>
                </div>

                <p
                  {...textAttributes(turn.targetLang)}
                  className="font-display text-lg sm:text-xl font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug tracking-[-0.01em] rtl:text-right"
                >
                  {turn.translatedText || '…'}
                </p>

                {turn.pronunciation && (
                  <p className="text-xs font-mono text-[#C42E15] dark:text-[#FF6B4F] leading-relaxed">
                    <span className="uppercase tracking-[0.08em] mr-1.5">
                      {t.speak.pronunciationLabel}
                    </span>
                    <span className="font-sans text-[#3F3E39] dark:text-[#D4D2C9]">
                      {turn.pronunciation}
                    </span>
                  </p>
                )}

                <p
                  {...textAttributes(turn.sourceLang)}
                  className="text-sm text-[#595751] dark:text-[#A3A19A] leading-relaxed rtl:text-right"
                >
                  {turn.sourceText}
                </p>

                {turn.culturalNote && (
                  <p
                    className={
                      isApproximateTurn(turn)
                        ? 'rounded-[2px] border border-[#D97706]/35 bg-[#FEF3C7] dark:bg-[#2A2210] px-3 py-1.5 text-xs font-medium text-[#92400E] dark:text-[#FDE68A]'
                        : 'text-xs text-[#595751] dark:text-[#A3A19A]'
                    }
                  >
                    {turn.culturalNote}
                  </p>
                )}

                <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!turn.translatedText.trim()}
                    onClick={() => onPlayTurn(turn)}
                    aria-label={
                      isPlayingThis
                        ? `Stop ${toLang.name} audio`
                        : `Listen: “${turn.sourceText}” in ${toLang.name}`
                    }
                    className={`min-h-[36px] px-2.5 py-1 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 ${
                      isPlayingThis
                        ? 'bg-[#D9381E] dark:bg-[#F04E32] border-[#D9381E] dark:border-[#F04E32] text-white font-semibold'
                        : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                    }`}
                  >
                    {isPlayingThis ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>{t.speak.stop}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t.interpret.listen}</span>
                      </>
                    )}
                  </button>

                  {isPlayingThis && (
                    <SoundWaveVisualizer
                      mode="speaking"
                      level={0.68}
                      label="Speaking"
                      barCount={10}
                      compact
                      hapticPulseKey={hapticPulseKey}
                    />
                  )}

                  {turn.translatedText.trim() && !turn.isLiveDraft && (
                    <button
                      type="button"
                      data-testid="star-turn-btn"
                      aria-pressed={starred}
                      aria-label={starred ? t.speak.starred : t.speak.star}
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
                      className={`min-h-[36px] px-2.5 py-1 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        starred
                          ? 'bg-[#FEF3C7] dark:bg-[#2A2210] border-[#D97706]/50 text-[#B45309] dark:text-[#FBBF24] font-semibold'
                          : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
                      <span>{starred ? t.speak.starred : t.speak.star}</span>
                    </button>
                  )}

                  {onShowCard && turn.translatedText.trim() && (
                    <button
                      type="button"
                      data-testid="turn-show-card-btn"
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
                      aria-label={`${t.showCard.openCard}: ${turn.translatedText}`}
                      className="min-h-[36px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
                      <span>{t.showCard.openCard}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!turn.translatedText.trim()}
                    onClick={() => onCopyTurn(turn)}
                    aria-label={`Copy ${toLang.name} translation`}
                    className="min-h-[36px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
                  >
                    {copiedTurnId === turn.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>{t.interpret.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t.interpret.copy}</span>
                      </>
                    )}
                  </button>

                  {onFlipTurn && !turn.isLiveDraft && (
                    <button
                      type="button"
                      disabled={isFlippingThis}
                      onClick={() => onFlipTurn(turn)}
                      aria-label={`Flip direction to ${toLang.name} → ${fromLang.name}`}
                      className="min-h-[36px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>
                        {isFlippingThis ? t.interpret.flipping : t.interpret.flipDirection}
                      </span>
                    </button>
                  )}

                  {onDeleteTurn && !turn.isLiveDraft && (
                    <button
                      type="button"
                      onClick={() => onDeleteTurn(turn)}
                      aria-label="Delete this turn"
                      className="min-h-[36px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-xs font-medium text-[#595751] dark:text-[#A3A19A] hover:bg-[#FEF2F2] dark:hover:bg-[#251212] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.interpret.deleteBtn}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Integrated Studio Composer */}
      <form
        onSubmit={(e) => onSubmitTyped(e)}
        className="p-4 bg-[#E5E2DB]/45 dark:bg-[#111110] border-t border-[#D1CEC6] dark:border-[#2A2A27] space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A] mr-1">
            {t.interpret.inputLabel}
          </span>
          <div className="inline-flex border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden divide-x divide-[#D1CEC6] dark:divide-[#2A2A27]">
            {(['auto', 'a', 'b'] as const).map((mode) => {
              const label =
                mode === 'auto' ? t.interpret.autoInput : mode === 'a' ? langA.name : langB.name;
              const flagCode = mode === 'a' ? langA.code : mode === 'b' ? langB.code : null;
              const active = typedSpeaker === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeTypedSpeaker(mode)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110]'
                      : 'bg-[#FAFAF7] dark:bg-[#191917] text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {flagCode && <LanguageFlag code={flagCode} size="xs" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="quick-translate-input" className="sr-only">
            Type a phrase to translate
          </label>
          <input
            id="quick-translate-input"
            type="text"
            value={typedText}
            maxLength={1500}
            dir="auto"
            onChange={(e) => onChangeTypedText(e.target.value)}
            placeholder={
              effectiveOffline
                ? t.interpret.typePlaceholderOffline
                : `${langA.name} / ${langB.name} — ${t.interpret.typePlaceholderOnline}`
            }
            className="flex-1 min-h-[42px] px-3.5 py-2 bg-[#FAFAF7] dark:bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] text-sm text-[#111110] dark:text-[#F3F2EE] placeholder:text-[#787670] dark:placeholder:text-[#6E6C66] focus:outline-none focus:ring-2 focus:ring-[#D9381E]"
          />
          <button
            type="submit"
            disabled={!typedText.trim() || isTranslatingText}
            aria-label="Translate typed phrase"
            className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-3.5 h-3.5 text-[#F04E32] dark:text-[#D9381E]" />
            <span>
              {isTranslatingText ? t.interpret.translatingBtn : t.interpret.translateBtn}
            </span>
          </button>
        </div>
      </form>
    </section>
  );
}
