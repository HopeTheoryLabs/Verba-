import { Loader2, Lock, Mic, ShieldCheck, Square, Volume2 } from 'lucide-react';
import type { LiveConnectionState } from '../hooks/useLiveSession';
import type { TravelLanguage } from '../utils/languages';
import type { SpeechGateSnapshot } from '../utils/speechTurnGate';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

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
  onSignIn: () => void;
}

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
  onSignIn,
}: QuickMicOrbProps) {
  const liveAuraScale =
    waveMode === 'speaking'
      ? 1 + Math.min(0.45, activeLevel * 0.9)
      : waveMode === 'recording'
        ? 1 + Math.min(0.48, micLevel * 1.18)
        : isActive
          ? 1.08
          : 1;

  // SVG countdown ring geometry (r = 92 inside 200x200 viewBox)
  const ringCircumference = 2 * Math.PI * 92;
  const pauseStrokeOffset =
    ringCircumference * (1 - Math.min(1, Math.max(0.04, speechGate.pauseProgress)));

  return (
    <>
      <div className="relative w-68 h-68 sm:w-76 sm:h-76 flex items-center justify-center select-none">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full blur-2xl animate-mic-glow ${
            waveMode === 'speaking'
              ? 'bg-[#c59633]/45 dark:bg-[#d9ac48]/45'
              : isActive
                ? 'bg-[#c59633]/40 dark:bg-[#d9ac48]/38'
                : 'bg-[#c59633]/25 dark:bg-[#d9ac48]/26'
          }`}
        />

        {!isActive && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-[#c59633]/45 dark:border-[#d9ac48]/45 animate-mic-pulse-ring"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-[#c59633]/30 dark:border-[#d9ac48]/30 animate-mic-pulse-ring-delayed"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-[#0b1220]/10 dark:border-[#d9ac48]/18 animate-mic-breathe"
            />
          </>
        )}

        {isActive && (
          <>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border-2 animate-mic-ripple ${
                waveMode === 'speaking'
                  ? 'border-[#c59633]/75 dark:border-[#d9ac48]/80'
                  : waveMode === 'recording'
                    ? 'border-[#c59633]/70 dark:border-[#d9ac48]/75'
                    : 'border-[#c59633]/45 dark:border-[#d9ac48]/50'
              }`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border animate-mic-ripple-delayed ${
                waveMode === 'speaking'
                  ? 'border-[#c59633]/50 dark:border-[#d9ac48]/55'
                  : 'border-[#c59633]/35 dark:border-[#d9ac48]/40'
              }`}
            />
          </>
        )}

        <span
          aria-hidden="true"
          className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full transition-transform duration-100 ease-out ${
            waveMode === 'speaking'
              ? 'bg-[#c59633]/25 dark:bg-[#d9ac48]/24'
              : waveMode === 'recording'
                ? 'bg-[#c59633]/22 dark:bg-[#d9ac48]/22'
                : isActive
                  ? 'bg-[#c59633]/12 dark:bg-[#d9ac48]/14'
                  : 'bg-transparent'
          }`}
          style={{ transform: `scale(${liveAuraScale.toFixed(3)})` }}
        />

        {(waveMode === 'waiting_pause' || liveState === 'connecting') && (
          <svg
            aria-hidden="true"
            viewBox="0 0 200 200"
            className={`pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 -rotate-90 ${
              liveState === 'connecting' ? 'animate-spin' : ''
            }`}
          >
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-slate-200/70 dark:text-slate-800/80"
            />
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                liveState === 'connecting' ? ringCircumference * 0.72 : pauseStrokeOffset
              }
              className="text-[#c59633] dark:text-[#d9ac48] transition-[stroke-dashoffset] duration-100"
            />
          </svg>
        )}

        <button
          type="button"
          data-testid="quick-mic-btn"
          disabled={signingIn}
          aria-pressed={isActive}
          aria-label={
            needsSignIn
              ? 'Sign in with Google to start live voice'
              : isActive
                ? 'Stop live voice'
                : `Start live voice between ${langA.name} and ${langB.name}`
          }
          onClick={onToggleMic}
          className={`relative z-10 w-40 h-40 sm:w-48 sm:h-48 rounded-full flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-[#c59633] ${
            waveMode === 'speaking'
              ? 'bg-gradient-to-b from-[#e4ba59] to-[#c59633] text-[#0b1220] shadow-[0_0_54px_-6px_rgba(217,172,72,0.72)] ring-4 ring-[#d9ac48]/45'
              : isActive
                ? 'bg-gradient-to-b from-[#162440] to-[#0b1220] text-white shadow-[0_0_56px_-6px_rgba(217,172,72,0.58)] ring-2 ring-[#d9ac48]'
                : 'bg-gradient-to-b from-[#15223b] to-[#0b1220] hover:from-[#1b2b4a] hover:to-[#0d1628] text-white shadow-[0_14px_48px_-8px_rgba(197,150,51,0.42)] dark:shadow-[0_0_50px_-8px_rgba(217,172,72,0.45)] ring-2 ring-[#c59633]/75 dark:ring-[#d9ac48]/80 hover:ring-[#d9ac48]'
          }`}
        >
          {hapticPulseKey > 0 && (
            <span
              key={hapticPulseKey}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full animate-haptic-bump"
            />
          )}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12"
          />

          {liveState === 'connecting' || signingIn ? (
            <Loader2
              className="w-12 h-12 sm:w-14 sm:h-14 text-[#e2b95b] animate-spin"
              strokeWidth={1.75}
            />
          ) : needsSignIn ? (
            <Lock
              className="w-11 h-11 sm:w-12 sm:h-12 text-[#e2b95b] drop-shadow-[0_0_12px_rgba(217,172,72,0.45)]"
              strokeWidth={1.75}
            />
          ) : waveMode === 'speaking' ? (
            <Volume2 className="w-12 h-12 sm:w-14 sm:h-14" strokeWidth={1.9} />
          ) : isActive ? (
            <Square className="w-10 h-10 sm:w-11 sm:h-11 fill-current text-[#e2b95b]" />
          ) : (
            <Mic
              className="w-12 h-12 sm:w-14 sm:h-14 text-[#e2b95b] drop-shadow-[0_0_12px_rgba(217,172,72,0.55)]"
              strokeWidth={1.75}
            />
          )}

          <span
            className={`text-[11px] font-semibold tracking-[0.16em] uppercase ${
              waveMode === 'speaking' ? 'text-[#0b1220]/85' : 'text-slate-200'
            }`}
          >
            {signingIn
              ? 'Signing in'
              : needsSignIn
                ? 'Sign in'
                : liveState === 'connecting'
                  ? 'Starting'
                  : waveMode === 'speaking'
                    ? 'Speaking'
                    : isActive
                      ? 'Stop'
                      : 'Speak'}
          </span>
        </button>
      </div>

      <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0b1220] dark:text-white text-center">
        {primaryStatusLabel}
      </h1>

      <div className="min-h-[26px] flex items-center justify-center">
        {isActive || replayingTurnId ? (
          <SoundWaveVisualizer
            compact
            mode={waveMode}
            level={activeLevel}
            barCount={16}
            label={
              waveMode === 'speaking'
                ? replayingTurnId
                  ? 'Replaying voice'
                  : 'Voice playback'
                : waveMode === 'recording'
                  ? 'Voice detected'
                  : waveMode === 'waiting_pause'
                    ? 'Pause countdown'
                    : waveMode === 'translating'
                      ? 'Translating'
                      : speechGate.ambientQuality === 'noisy'
                        ? 'Noise filter active'
                        : 'Listening'
            }
            hapticPulseKey={hapticPulseKey}
          />
        ) : needsSignIn ? (
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{signingIn ? 'Opening Google sign-in…' : 'Continue with Google'}</span>
          </button>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isEffectiveOffline
              ? 'Your saved phrases still work.'
              : 'Speak either language. Verba works out who is talking.'}
          </p>
        )}
      </div>
    </>
  );
}
