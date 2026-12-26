import { memo, useEffect, useRef, type FormEvent } from 'react';
import { Check, Copy, RotateCcw, Send, Sparkles, Square, Volume2 } from 'lucide-react';
import type { TypedSpeakerMode } from '../hooks/useLiveInterpreter';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, getLanguageDirection } from '../utils/languages';
import { SoundWaveVisualizer } from './SoundWaveVisualizer';

interface TranscriptCardProps {
  turn: ConversationTurn;
  isPlaying: boolean;
  isCopied: boolean;
  hapticPulseKey: number;
  onPlay: (turn: ConversationTurn) => void;
  onCopy: (turn: ConversationTurn) => void;
}

const TranscriptCard = memo(function TranscriptCard({
  turn,
  isPlaying,
  isCopied,
  hapticPulseKey,
  onPlay,
  onCopy,
}: TranscriptCardProps) {
  const fromLang = getLanguageByCode(turn.sourceLang);
  const toLang = getLanguageByCode(turn.targetLang);

  return (
    <article className="py-4 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {fromLang.name} → {toLang.name}
        </span>
        <span className="font-mono">{turn.timestamp}</span>
      </div>

      <p
        dir={getLanguageDirection(toLang.code)}
        lang={toLang.bcp47}
        className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug"
      >
        {turn.translatedText || '…'}
      </p>
      <p
        dir={getLanguageDirection(fromLang.code)}
        lang={fromLang.bcp47}
        className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
      >
        {turn.sourceText}
      </p>

      {turn.culturalNote && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{turn.culturalNote}</p>
      )}

      <div className="pt-1 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={!turn.translatedText.trim()}
          onClick={() => onPlay(turn)}
          aria-label={
            isPlaying
              ? `Stop ${toLang.name} audio for turn ${turn.id}`
              : `Play ${toLang.name} audio for turn ${turn.id}`
          }
          className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
            isPlaying
              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-[#8f6814] dark:text-[#d9ac48] font-semibold'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
          }`}
        >
          {isPlaying ? (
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

        {isPlaying && (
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
          onClick={() => onCopy(turn)}
          aria-label={`Copy ${toLang.name} translation`}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5 disabled:opacity-45"
        >
          {isCopied ? (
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
      </div>
    </article>
  );
});

interface TranscriptFeedProps {
  sourceLang: string;
  targetLang: string;
  turns: ConversationTurn[];
  effectiveOffline: boolean;
  playingTurnId: string | null;
  copiedTurnId: string | null;
  hapticPulseKey: number;
  typedText: string;
  typedSpeaker: TypedSpeakerMode;
  isTranslatingText: boolean;
  canUndoClear: boolean;
  onChangeTypedText: (val: string) => void;
  onChangeTypedSpeaker: (mode: TypedSpeakerMode) => void;
  onSubmitTyped: (e: FormEvent) => void;
  onPlayTurn: (turn: ConversationTurn) => void;
  onCopyTurn: (turn: ConversationTurn) => void;
  onLoadSample: () => void;
  onUndoClear: () => void;
  onDismissUndo: () => void;
}

export function TranscriptFeed({
  sourceLang,
  targetLang,
  turns,
  effectiveOffline,
  playingTurnId,
  copiedTurnId,
  hapticPulseKey,
  typedText,
  typedSpeaker,
  isTranslatingText,
  canUndoClear,
  onChangeTypedText,
  onChangeTypedSpeaker,
  onSubmitTyped,
  onPlayTurn,
  onCopyTurn,
  onLoadSample,
  onUndoClear,
  onDismissUndo,
}: TranscriptFeedProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(turns.length);

  useEffect(() => {
    if (turns.length > prevCountRef.current) {
      feedEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
    prevCountRef.current = turns.length;
  }, [turns.length]);

  const visibleTurns = turns.slice(-100);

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

      {canUndoClear && (
        <div
          role="status"
          className="px-5 py-2.5 bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <span>Conversation history cleared.</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onUndoClear}
              className="font-semibold underline inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
            <button type="button" onClick={onDismissUndo} className="opacity-75 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div
        data-testid="conversation-feed"
        className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto px-5"
      >
        {visibleTurns.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Start speaking or type a phrase below
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Translations appear here in real time with one-tap voice playback.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadSample}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#141f35] inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#c59633]" />
              <span>Try sample {langA.name} → {langB.name} turn</span>
            </button>
          </div>
        ) : (
          visibleTurns.map((turn) => (
            <TranscriptCard
              key={turn.id}
              turn={turn}
              isPlaying={playingTurnId === turn.id}
              isCopied={copiedTurnId === turn.id}
              hapticPulseKey={hapticPulseKey}
              onPlay={onPlayTurn}
              onCopy={onCopyTurn}
            />
          ))
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Quick Type-to-Translate Composer */}
      <form
        onSubmit={onSubmitTyped}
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
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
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
            maxLength={1500}
            value={typedText}
            onChange={(e) => onChangeTypedText(e.target.value)}
            placeholder={
              effectiveOffline
                ? 'Type an emergency, medical, business, or transit phrase (offline)...'
                : `Type in ${langA.name} or ${langB.name}...`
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
            <span>{isTranslatingText ? 'Translating...' : 'Translate'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
