import { Loader2, Lock, Mic, Square, Volume2 } from 'lucide-react';
import { useAudioSignalStatus } from '../contexts/AudioDiagnosticsContext';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { LiveConnectionState } from '../hooks/useLiveSession';
import type { TravelLanguage } from '../utils/languages';
import type { SpeechGateSnapshot } from '../utils/speechTurnGate';
import { BroadcastSpectrumAnalyzer } from './BroadcastSpectrumAnalyzer';
import type { WaveMode } from './SoundWaveVisualizer';

interface QuickMicOrbProps {
  liveState: LiveConnectionState;
  isActive: boolean;
  needsSignIn: boolean;
  signingIn: boolean;
  isEffectiveOffline: boolean;
  replayingTurnId: string | null;
  waveMode: WaveMode;
  activeLevel: number;
  micLevel: number;
  speechGate: SpeechGateSnapshot;
  hapticPulseKey: number;
  primaryStatusLabel: string;
  langA: TravelLanguage;
  langB: TravelLanguage;
  onToggleMic: () => void;
}

const DIAL_TICKS = Array.from({ length: 48 }, (_, index) => {
  const angle = (index / 48) * 360;
  const isMajor = index % 4 === 0;
  return { index, angle, isMajor };
});

export function QuickMicOrb({
  liveState,
  isActive,
  needsSignIn,
  signingIn,
  isEffectiveOffline,
  replayingTurnId,
  waveMode,
  activeLevel,
  micLevel,
  speechGate,
  hapticPulseKey,
  primaryStatusLabel,
  langA,
  langB,
  onToggleMic,
}: QuickMicOrbProps) {
  const { t } = useUiLocale();
  const signalStatus = useAudioSignalStatus();
  const showSpectrumConsole = isActive || Boolean(replayingTurnId) || signalStatus.signalActive;

  // Precision SVG dial ring (r = 96 inside 240x240 viewBox)
  const ringCircumference = 2 * Math.PI * 96;
  const signalFraction =
    liveState === 'connecting'
      ? 0.28
      : waveMode === 'waiting_pause'
        ? Math.min(1, Math.max(0.05, speechGate.pauseProgress))
        : isActive
          ? Math.min(1, Math.max(0.1, waveMode === 'speaking' ? activeLevel : micLevel * 1.35))
          : 0;
  const signalStrokeOffset = ringCircumference * (1 - signalFraction);
  const isLiveRed = isActive || waveMode === 'speaking';

  return (
    <>
      <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center select-none">
        {/* Precision-engraved 48-tick studio bezel dial (zero blur / zero AI neon) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          <circle
            cx="120"
            cy="120"
            r="116"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            className="text-[#D1CEC6] dark:text-[#2A2A27]"
          />
          <circle
            cx="120"
            cy="120"
            r="96"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            className="text-[#D1CEC6]/70 dark:text-[#262623]"
          />
          {DIAL_TICKS.map((tick) => {
            const wavePhase = (tick.index / 48) * Math.PI * 6;
            const reactiveActive = isActive || signalStatus.signalActive;
            const liveAmp = reactiveActive
              ? Math.min(
                  1,
                  Math.max(
                    0.18,
                    waveMode === 'speaking' ? activeLevel : Math.max(micLevel * 1.4, signalStatus.isTestingMic ? 0.55 : 0.22),
                  ),
                )
              : 0;
            const tickExtend = reactiveActive
              ? Math.abs(Math.sin(wavePhase + liveAmp * 5)) * liveAmp * 6.5
              : 0;
            const y1 = (tick.isMajor ? 6 : 10) - tickExtend * 0.45;
            const y2 = 18 + tickExtend * 0.55;
            const isHighlightedTick = reactiveActive && tickExtend > 1.8;

            return (
              <line
                key={tick.index}
                x1="120"
                y1={y1}
                x2="120"
                y2={y2}
                stroke="currentColor"
                strokeWidth={tick.isMajor ? 1.5 : 1}
                transform={`rotate(${tick.angle} 120 120)`}
                className={
                  isHighlightedTick
                    ? waveMode === 'listening'
                      ? 'text-[#15803D] dark:text-emerald-400 transition-colors duration-100'
                      : 'text-[#D9381E] dark:text-[#F04E32] transition-colors duration-100'
                    : tick.isMajor
                      ? 'text-[#787670] dark:text-[#6B6963]'
                      : 'text-[#C2BFB7] dark:text-[#33332F]'
                }
              />
            );
          })}
          {(isActive || liveState === 'connecting' || signalStatus.signalActive) && (
            <circle
              cx="120"
              cy="120"
              r="96"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="butt"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                signalStatus.isTestingMic && !isActive
                  ? ringCircumference * 0.35
                  : signalStrokeOffset
              }
              transform="rotate(-90 120 120)"
              className={`text-[#D9381E] dark:text-[#F04E32] transition-[stroke-dashoffset] duration-100 ${
                liveState === 'connecting' ? 'origin-center animate-spin' : ''
              }`}
            />
          )}
        </svg>

        {/* Recessed machined chassis well */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute w-[172px] h-[172px] sm:w-[188px] sm:h-[188px] rounded-full bg-[#E5E2DB] dark:bg-[#0E0E0D] border border-[#C8C5BC] dark:border-[#2C2C28]"
        />

        {/* Physical machined studio transducer actuator */}
        <button
          type="button"
          data-testid="quick-mic-btn"
          disabled={signingIn}
          aria-pressed={isActive}
          aria-label={
            needsSignIn
              ? t.speak.signInToStart
              : isActive
                ? t.speak.orbStop
                : `${t.speak.orbSpeak}: ${langA.name} ↔ ${langB.name}`
          }
          onClick={onToggleMic}
          className={`relative z-10 w-[152px] h-[152px] sm:w-[166px] sm:h-[166px] rounded-full flex flex-col items-center justify-center gap-2 cursor-pointer transition-all duration-150 active:scale-[0.97] disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9381E] ${
            isLiveRed
              ? 'bg-[#D9381E] hover:bg-[#BE2D16] dark:bg-[#E24428] dark:hover:bg-[#CE361B] text-[#FAFAF7] border border-[#9E2411] dark:border-[#FF7A63]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_6px_rgba(17,17,16,0.22)]'
              : 'bg-[#171715] hover:bg-[#232320] dark:bg-[#1E1E1B] dark:hover:bg-[#282824] text-[#F3F2EE] border border-[#0B0B0A] dark:border-[#3A3A35] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_8px_rgba(17,17,16,0.18)]'
          }`}
        >
          {hapticPulseKey > 0 && (
            <span
              key={hapticPulseKey}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full animate-haptic-bump"
            />
          )}

          {/* Subtle engraved inner hardware seam */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-full border border-white/10"
          />

          {/* Top tally indicator bar */}
          <span
            aria-hidden="true"
            className={`w-5 h-[2px] mb-1 transition-colors ${
              isLiveRed ? 'bg-white' : 'bg-[#D9381E] dark:bg-[#F04E32]'
            }`}
          />

          {liveState === 'connecting' || signingIn ? (
            <Loader2 className="w-9 h-9 text-[#F3F2EE] animate-spin" strokeWidth={1.75} />
          ) : needsSignIn ? (
            <Lock className="w-8 h-8 text-[#F3F2EE]" strokeWidth={1.75} />
          ) : waveMode === 'speaking' ? (
            <Volume2 className="w-9 h-9" strokeWidth={1.85} />
          ) : isActive ? (
            <Square className="w-7 h-7 fill-current" />
          ) : (
            <Mic className="w-9 h-9 text-[#F3F2EE]" strokeWidth={1.75} />
          )}

          <span className="font-mono text-[11px] font-medium tracking-[0.1em] text-[#F3F2EE]/90">
            {signingIn
              ? t.speak.orbSigningIn
              : needsSignIn
                ? t.speak.orbSignIn
                : liveState === 'connecting'
                  ? t.speak.orbStarting
                  : waveMode === 'speaking'
                    ? t.speak.orbSpeaking
                    : isActive
                      ? t.speak.orbStop
                      : t.speak.orbSpeak}
          </span>
        </button>
      </div>

      <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-[#111110] dark:text-[#F3F2EE] text-center">
        {primaryStatusLabel}
      </h1>

      <div className="w-full max-w-lg min-h-[26px] flex items-center justify-center">
        {showSpectrumConsole ? (
          <BroadcastSpectrumAnalyzer
            mode={signalStatus.isTestingMic && !isActive ? 'recording' : waveMode}
            level={activeLevel}
            height={88}
            pauseProgress={speechGate.pauseProgress}
            label={
              signalStatus.isTestingMic && !isActive
                ? 'Studio Monitor Bus'
                : waveMode === 'speaking'
                  ? replayingTurnId
                    ? t.speak.replayingTranslation
                    : t.speak.speakingTranslation
                  : waveMode === 'recording'
                    ? t.speak.listeningClosely
                    : waveMode === 'waiting_pause'
                      ? t.speak.translating
                      : waveMode === 'translating'
                        ? t.speak.translating
                        : t.speak.listening
            }
            hapticPulseKey={hapticPulseKey}
          />
        ) : needsSignIn ? (
          <p className="text-xs text-[#595751] dark:text-[#A3A19A]">{t.speak.signInHelper}</p>
        ) : (
          <p className="text-sm text-[#595751] dark:text-[#A3A19A]">
            {isEffectiveOffline ? t.speak.offlineHelper : t.speak.autoDetectHelper}
          </p>
        )}
      </div>
    </>
  );
}
