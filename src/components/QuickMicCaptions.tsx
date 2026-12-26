import { ArrowRight, Volume2 } from 'lucide-react';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, textAttributes, type TravelLanguage } from '../utils/languages';

interface QuickMicCaptionsProps {
  recentTurns: ConversationTurn[];
  draftInput: string;
  draftOutput: string;
  draftSourceLang: TravelLanguage;
  draftTargetLang: TravelLanguage;
  replayingTurnId: string | null;
  onReplayTurn: (turn: ConversationTurn) => void;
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
  onOpenInterpret,
  onOpenOfflinePacks,
}: QuickMicCaptionsProps) {
  const visibleCaptions = recentTurns.slice(-3);
  const hasLiveCaption = Boolean(draftInput || draftOutput || visibleCaptions.length > 0);

  return (
    <div className="w-full max-w-2xl min-h-[64px] flex flex-col items-center justify-end gap-3">
      {hasLiveCaption ? (
        <div data-testid="speak-bilingual-captions" className="w-full space-y-2.5">
          {visibleCaptions.map((turn) => {
            const turnSrc = getLanguageByCode(turn.sourceLang);
            const turnTgt = getLanguageByCode(turn.targetLang);
            const isSpeakerB = turn.speaker === 'b';
            const isReplaying = replayingTurnId === turn.id;
            return (
              <article
                key={turn.id}
                className={`w-full rounded-2xl border px-4 sm:px-5 py-3.5 transition-colors ${
                  isSpeakerB
                    ? 'border-[#c59633]/40 dark:border-[#d9ac48]/35 bg-[#c59633]/[0.05] dark:bg-[#d9ac48]/[0.06]'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0f172a]/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                  <span
                    className={`font-semibold tracking-wide ${
                      isSpeakerB
                        ? 'text-[#7c580f] dark:text-[#d9ac48]'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {turnSrc.name} → {turnTgt.name}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {turn.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() => onReplayTurn(turn)}
                      aria-label={
                        isReplaying
                          ? 'Stop audio replay'
                          : `Replay ${turnTgt.name} translation aloud`
                      }
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isReplaying
                          ? 'bg-[#c59633] text-[#0b1220]'
                          : 'bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isReplaying ? 'Stop' : 'Replay'}</span>
                    </button>
                  </div>
                </div>
                <p
                  {...textAttributes(turn.targetLang)}
                  className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug rtl:text-right"
                >
                  {turn.translatedText}
                </p>
                <p
                  {...textAttributes(turn.sourceLang)}
                  className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed mt-1 rtl:text-right"
                >
                  {turn.sourceText}
                </p>
                {turn.culturalNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {turn.culturalNote}
                  </p>
                )}
              </article>
            );
          })}

          {(draftInput || draftOutput) && (
            <div className="w-full rounded-2xl border border-[#c59633]/60 dark:border-[#d9ac48]/60 bg-white dark:bg-[#111c30] px-4 sm:px-5 py-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8f6814] dark:text-[#d9ac48]">
                <span>
                  {draftSourceLang.name} → {draftTargetLang.name} · Live
                </span>
              </div>
              {draftInput && (
                <p
                  {...textAttributes(draftSourceLang.code)}
                  className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed rtl:text-right"
                >
                  {draftInput}
                </p>
              )}
              {draftOutput && (
                <p
                  {...textAttributes(draftTargetLang.code)}
                  className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug rtl:text-right"
                >
                  {draftOutput}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 px-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {recentTurns.length} {recentTurns.length === 1 ? 'turn' : 'turns'} in this
              conversation
            </span>
            <button
              type="button"
              onClick={onOpenInterpret}
              className="min-h-[44px] px-2 font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open full transcript</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-5 text-xs text-slate-600 dark:text-slate-400">
          <button
            type="button"
            onClick={onOpenInterpret}
            className="min-h-[44px] px-2 inline-flex items-center gap-1 hover:text-[#0b1220] dark:hover:text-white transition-colors cursor-pointer"
          >
            <span>Full interpreter</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenOfflinePacks}
            className="min-h-[44px] px-2 inline-flex items-center gap-1 hover:text-[#0b1220] dark:hover:text-white transition-colors cursor-pointer"
          >
            <span>Offline Packs</span>
          </button>
        </div>
      )}
    </div>
  );
}
