import { ArrowLeftRight, Check, Copy, History, Send, Square, Trash2, Volume2 } from 'lucide-react';
import type { FormEvent, RefObject } from 'react';
import type { ConversationTurn, SpeakerSide } from '../utils/interpreterState';
import { getLanguageByCode, textAttributes, type TravelLanguage } from '../utils/languages';
import { isApproximateTurn } from '../utils/turns';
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
  onDeleteTurn?: (turn: ConversationTurn) => void;
  onLoadOlderTurns?: () => void;
}

export function ConversationFeed({
  turns,
  langA,
  langB,
  effectiveOffline,
  playingTurnId,
  copiedTurnId,
  flippingTurnId,
  hasMoreHistory = false,
  loadingOlder = false,
  hapticPulseKey,
  typedText,
  typedSpeaker,
  isTranslatingText,
  feedEndRef,
  onChangeTypedText,
  onChangeTypedSpeaker,
  onSubmitTyped,
  onPlayTurn,
  onCopyTurn,
  onFlipTurn,
  onDeleteTurn,
  onLoadOlderTurns,
}: ConversationFeedProps) {
  return (
    <section
      aria-label="Conversation transcript"
      className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
    >
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Live Conversation
        </h2>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {turns.length} {turns.length === 1 ? 'turn' : 'turns'}
        </span>
      </div>

      <div
        data-testid="conversation-feed"
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto px-5"
      >
        {hasMoreHistory && onLoadOlderTurns && (
          <div className="py-3 flex justify-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={onLoadOlderTurns}
              className="min-h-[44px] px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <History className="w-3.5 h-3.5" />
              <span>{loadingOlder ? 'Loading earlier turns…' : 'Load earlier turns'}</span>
            </button>
          </div>
        )}

        {turns.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Start speaking or type a phrase below
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Translations appear here in real time with one-tap voice playback.
            </p>
          </div>
        ) : (
          turns.map((turn) => {
            const fromLang = getLanguageByCode(turn.sourceLang);
            const toLang = getLanguageByCode(turn.targetLang);
            const isPlayingThis = playingTurnId === turn.id;
            const isFlippingThis = flippingTurnId === turn.id;
            return (
              <article key={turn.id} className="py-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {fromLang.name} → {toLang.name}
                  </span>
                  <span className="font-mono">{turn.timestamp}</span>
                </div>

                <p
                  {...textAttributes(turn.targetLang)}
                  className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug rtl:text-right"
                >
                  {turn.translatedText || '…'}
                </p>
                <p
                  {...textAttributes(turn.sourceLang)}
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed rtl:text-right"
                >
                  {turn.sourceText}
                </p>

                {turn.culturalNote && (
                  <p
                    className={
                      isApproximateTurn(turn)
                        ? 'rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
                        : 'text-xs text-slate-500 dark:text-slate-400'
                    }
                  >
                    {turn.culturalNote}
                  </p>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!turn.translatedText.trim()}
                    onClick={() => onPlayTurn(turn)}
                    aria-label={
                      isPlayingThis
                        ? `Stop ${toLang.name} audio`
                        : `Listen: “${turn.sourceText}” in ${toLang.name}`
                    }
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
                      isPlayingThis
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-[#8f6814] dark:text-[#d9ac48] font-semibold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
                    }`}
                  >
                    {isPlayingThis ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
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

                  <button
                    type="button"
                    disabled={!turn.translatedText.trim()}
                    onClick={() => onCopyTurn(turn)}
                    aria-label={`Copy ${toLang.name} translation`}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    {copiedTurnId === turn.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  {onFlipTurn && !turn.isLiveDraft && (
                    <button
                      type="button"
                      disabled={isFlippingThis}
                      onClick={() => onFlipTurn(turn)}
                      aria-label={`Flip direction to ${toLang.name} → ${fromLang.name}`}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>{isFlippingThis ? 'Flipping…' : 'Flip direction'}</span>
                    </button>
                  )}

                  {onDeleteTurn && !turn.isLiveDraft && (
                    <button
                      type="button"
                      onClick={() => onDeleteTurn(turn)}
                      aria-label="Delete this turn"
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      <form
        onSubmit={(e) => onSubmitTyped(e)}
        className="p-4 bg-slate-50 dark:bg-[#141f35] border-t border-slate-200 dark:border-slate-800 space-y-2.5"
      >
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Input:</span>
          {(['auto', 'a', 'b'] as const).map((mode) => {
            const label = mode === 'auto' ? 'Auto' : mode === 'a' ? langA.name : langB.name;
            const active = typedSpeaker === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeTypedSpeaker(mode)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220]'
                    : 'bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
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
                ? 'Type a keyword, such as doctor…'
                : `Type ${langA.name} or ${langB.name}…`
            }
            className="flex-1 min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
          />
          <button
            type="submit"
            disabled={!typedText.trim() || isTranslatingText}
            aria-label="Translate typed phrase"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            <Send className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
            <span>{isTranslatingText ? 'Translating…' : 'Translate'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
