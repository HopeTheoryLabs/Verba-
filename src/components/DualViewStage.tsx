import { type RefObject } from 'react';
import {
  ArrowLeftRight,
  Mic,
  MicOff,
  Radio,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import type { LiveSpeakerMode } from '../hooks/useLiveInterpreter';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, getLanguageDirection } from '../utils/languages';
import type { SpeechGateSnapshot } from '../utils/speechTurnGate';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

interface DualViewStageProps {
  sourceLang: string;
  targetLang: string;
  latestTurn: ConversationTurn | null;
  activeSpeaker: LiveSpeakerMode | null;
  isAutoLive: boolean;
  muted: boolean;
  playingTurnId: string | null;
  gateSnapshot: SpeechGateSnapshot;
  liveWaveMode: WaveMode;
  liveWaveLabel: string;
  liveWaveLevelRef: RefObject<number>;
  hapticPulseKey: number;
  onToggleAutoLive: () => void;
  onCommitNow: () => void;
  onToggleMute: () => void;
  onSwapLanguages: () => void;
  onExitDualView: () => void;
  onPlayTurn: (turn: ConversationTurn) => void;
}

export function DualViewStage({
  sourceLang,
  targetLang,
  latestTurn,
  activeSpeaker,
  isAutoLive,
  muted,
  playingTurnId,
  gateSnapshot,
  liveWaveMode,
  liveWaveLabel,
  liveWaveLevelRef,
  hapticPulseKey,
  onToggleAutoLive,
  onCommitNow,
  onToggleMute,
  onSwapLanguages,
  onExitDualView,
  onPlayTurn,
}: DualViewStageProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);

  const topPartnerText = latestTurn
    ? latestTurn.speaker === 'a'
      ? latestTurn.translatedText
      : latestTurn.sourceText
    : `Ready in ${langB.name}`;
  const bottomUserText = latestTurn
    ? latestTurn.speaker === 'a'
      ? latestTurn.sourceText
      : latestTurn.translatedText
    : `Tap Auto-Detect or speak in ${langA.name}`;

  return (
    <section
      aria-label="Dual-View face-to-face split interpreter"
      data-testid="dual-view-stage"
      className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
    >
      <h1 className="sr-only">
        Dual-View {langA.name} and {langB.name} Face-to-Face Interpreter
      </h1>

      {/* Partner Side (Rotated 180° for across-the-table reading) */}
      <div
        data-testid="dual-view-top-panel"
        className="rotate-180 bg-[#0b1220] text-white p-6 sm:p-8 min-h-[220px] flex flex-col justify-between gap-4"
      >
        <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
          <span className="font-semibold text-[#d9ac48]">
            {langB.name} ({langB.nativeName})
          </span>
          <SoundWaveVisualizer
            mode={liveWaveMode}
            levelRef={liveWaveLevelRef}
            accent="light"
            label={liveWaveLabel}
            barCount={12}
            compact
            hapticPulseKey={hapticPulseKey}
          />
        </div>
        <p
          dir={getLanguageDirection(langB.code)}
          lang={langB.bcp47}
          className="font-display text-2xl sm:text-3xl font-bold leading-snug text-white"
        >
          {topPartnerText}
        </p>
      </div>

      {/* Center Controls */}
      <div className="bg-slate-50 dark:bg-[#141f35] border-y border-slate-200 dark:border-slate-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoLive}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              isAutoLive
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220]'
            }`}
          >
            {isAutoLive ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>Stop Auto-Detect</span>
              </>
            ) : (
              <>
                <Radio className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
                <span>Hands-Free Auto-Detect</span>
              </>
            )}
          </button>

          {activeSpeaker && gateSnapshot.canCommitNow && (
            <button
              type="button"
              onClick={onCommitNow}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] text-[#0b1220] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Translate Now</span>
            </button>
          )}

          {activeSpeaker && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {muted ? (
                <MicOff className="w-4 h-4 text-red-600 dark:text-red-400" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              <span>{muted ? 'Muted' : 'Mute'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwapLanguages}
            aria-label="Swap Dual-View languages"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-[#1c2a42] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap</span>
          </button>
          <button
            type="button"
            onClick={onExitDualView}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-[#1c2a42] text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Exit Dual-View
          </button>
        </div>
      </div>

      {/* Your Upright Side */}
      <div
        data-testid="dual-view-bottom-panel"
        className="bg-white dark:bg-[#0f172a] p-6 sm:p-8 min-h-[220px] flex flex-col justify-between gap-4"
      >
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {langA.name} ({langA.nativeName})
          </span>
          {latestTurn && (
            <button
              type="button"
              onClick={() => onPlayTurn(latestTurn)}
              className="inline-flex items-center gap-1.5 font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{playingTurnId === latestTurn.id ? 'Stop audio' : 'Play audio'}</span>
            </button>
          )}
        </div>
        <p
          dir={getLanguageDirection(langA.code)}
          lang={langA.bcp47}
          className="font-display text-2xl sm:text-3xl font-bold leading-snug text-slate-900 dark:text-white"
        >
          {bottomUserText}
        </p>
        {gateSnapshot.phase === 'waiting_pause' && (
          <div className="h-1.5 w-full rounded-full bg-amber-100 dark:bg-amber-950/70 overflow-hidden">
            <div
              className="h-full bg-[#c59633] dark:bg-[#d9ac48] transition-all duration-100 rounded-full"
              style={{ width: `${Math.round(gateSnapshot.pauseProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
