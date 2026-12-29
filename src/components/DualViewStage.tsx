import { ArrowLeftRight, Mic, MicOff, Radio, Send, Square, Volume2 } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { LiveSpeakerMode } from '../hooks/useLiveSession';
import type { ConversationTurn } from '../utils/interpreterState';
import { languageLabel, textAttributes, type TravelLanguage } from '../utils/languages';
import type { SpeechGateSnapshot } from '../utils/speechTurnGate';
import { LanguageFlag } from './OpenSourceMedia';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

interface DualViewStageProps {
  sourceLang: string;
  targetLang: string;
  langA: TravelLanguage;
  langB: TravelLanguage;
  latestTurn: ConversationTurn | null;
  topPartnerText: string;
  bottomUserText: string;
  activeSpeaker: LiveSpeakerMode | null;
  isAutoLive: boolean;
  muted: boolean;
  gateSnapshot: SpeechGateSnapshot;
  liveWaveMode: WaveMode;
  liveWaveLevel: number;
  liveWaveLabel: string;
  hapticPulseKey: number;
  playingTurnId: string | null;
  onToggleHandsFree: () => void;
  onCommitNow: () => void;
  onToggleMute: () => void;
  onSwapLanguages: () => void;
  onExitDualView: () => void;
  onPlayTurn: (turn: ConversationTurn) => void;
}

export function DualViewStage({
  sourceLang,
  targetLang,
  langA,
  langB,
  latestTurn,
  topPartnerText,
  bottomUserText,
  activeSpeaker,
  isAutoLive,
  muted,
  gateSnapshot,
  liveWaveMode,
  liveWaveLevel,
  liveWaveLabel,
  hapticPulseKey,
  playingTurnId,
  onToggleHandsFree,
  onCommitNow,
  onToggleMute,
  onSwapLanguages,
  onExitDualView,
  onPlayTurn,
}: DualViewStageProps) {
  const { t } = useUiLocale();

  return (
    <section
      aria-label="Dual-View face-to-face split interpreter"
      data-testid="dual-view-stage"
      className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden"
    >
      {/* Top Partner Panel — Matte Carbon Rotated 180° */}
      <div
        data-testid="dual-view-top-panel"
        className="rotate-180 bg-[#111110] text-[#F3F2EE] p-6 sm:p-8 min-h-[228px] flex flex-col justify-between gap-4"
      >
        <div className="flex items-center justify-between gap-3 text-xs text-[#A3A19A]">
          <span className="font-mono uppercase tracking-[0.1em] text-[#F3F2EE] inline-flex items-center gap-2">
            <LanguageFlag code={langB.code} size="md" />
            <span>CH B · {languageLabel(langB)}</span>
          </span>
          <SoundWaveVisualizer
            mode={liveWaveMode}
            level={liveWaveLevel}
            accent="light"
            label={liveWaveLabel}
            barCount={12}
            compact
            hapticPulseKey={hapticPulseKey}
          />
        </div>
        <p
          {...textAttributes(latestTurn ? targetLang : 'en')}
          className="font-display text-2xl sm:text-3xl font-semibold leading-snug tracking-[-0.015em] text-[#F3F2EE] rtl:text-right"
        >
          {topPartnerText}
        </p>
      </div>

      {/* Center Machined Transport Bar */}
      <div className="bg-[#E5E2DB] dark:bg-[#191917] border-y border-[#D1CEC6] dark:border-[#2A2A27] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleHandsFree}
            className={`min-h-[42px] px-4 py-2 rounded-[2px] text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-2 transition-colors cursor-pointer ${
              isAutoLive
                ? 'bg-[#D9381E] hover:bg-[#B82C16] dark:bg-[#F04E32] dark:hover:bg-[#D9381E] text-white'
                : 'bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110]'
            }`}
          >
            {isAutoLive ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t.interpret.stopHandsFree}</span>
              </>
            ) : (
              <>
                <Radio className="w-3.5 h-3.5 text-[#F04E32] dark:text-[#D9381E]" />
                <span>{t.interpret.startHandsFree}</span>
              </>
            )}
          </button>

          {activeSpeaker && gateSnapshot.canCommitNow && (
            <button
              type="button"
              onClick={onCommitNow}
              className="min-h-[42px] px-3.5 py-2 rounded-[2px] bg-[#D9381E] hover:bg-[#B82C16] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.speak.translateNow}</span>
            </button>
          )}

          {activeSpeaker && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
              className="min-h-[42px] px-3 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {muted ? (
                <MicOff className="w-4 h-4 text-[#D9381E] dark:text-[#F04E32]" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              <span>{muted ? t.interpret.muted : t.interpret.mute}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwapLanguages}
            aria-label="Swap Dual-View languages"
            className="min-h-[42px] px-3 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{t.interpret.swap}</span>
          </button>
          <button
            type="button"
            onClick={onExitDualView}
            className="min-h-[42px] px-3 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] cursor-pointer transition-colors"
          >
            {t.interpret.exitDualView}
          </button>
        </div>
      </div>

      {/* Bottom User Panel — Warm Studio Paper / Matte Carbon */}
      <div
        data-testid="dual-view-bottom-panel"
        className="bg-[#FAFAF7] dark:bg-[#141413] p-6 sm:p-8 min-h-[228px] flex flex-col justify-between gap-4"
      >
        <div className="flex items-center justify-between gap-3 text-xs text-[#595751] dark:text-[#A3A19A]">
          <span className="font-mono uppercase tracking-[0.1em] text-[#111110] dark:text-[#F3F2EE] inline-flex items-center gap-2">
            <LanguageFlag code={langA.code} size="md" />
            <span>CH A · {languageLabel(langA)}</span>
          </span>
          {latestTurn && (
            <button
              type="button"
              onClick={() => onPlayTurn(latestTurn)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#D9381E] dark:text-[#F04E32] hover:underline cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>
                {playingTurnId === latestTurn.id ? t.interpret.stopAudio : t.interpret.playAudio}
              </span>
            </button>
          )}
        </div>
        <p
          {...textAttributes(latestTurn ? sourceLang : 'en')}
          className="font-display text-2xl sm:text-3xl font-semibold leading-snug tracking-[-0.015em] text-[#111110] dark:text-[#F3F2EE] rtl:text-right"
        >
          {bottomUserText}
        </p>
        {gateSnapshot.phase === 'waiting_pause' && (
          <div className="h-[3px] w-full bg-[#E5E2DB] dark:bg-[#2A2A27] overflow-hidden">
            <div
              className="h-full bg-[#D9381E] dark:bg-[#F04E32] transition-all duration-100"
              style={{ width: `${Math.round(gateSnapshot.pauseProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
