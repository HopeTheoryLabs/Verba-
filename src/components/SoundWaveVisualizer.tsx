import { useEffect, useState } from 'react';
import {
  buildCompactSvgWavePath,
  synthesizeListeningWaveform,
} from '../utils/waveformRenderer';
import { BroadcastSpectrumAnalyzer } from './BroadcastSpectrumAnalyzer';

export type WaveMode =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'waiting_pause'
  | 'translating'
  | 'speaking';

interface SoundWaveVisualizerProps {
  mode: WaveMode;
  level: number;
  accent?: 'cobalt' | 'amber' | 'light';
  label?: string;
  sublabel?: string;
  barCount?: number;
  compact?: boolean;
  /** 0..1 progress of silence pause countdown when mode === 'waiting_pause' */
  pauseProgress?: number;
  /** Incrementing counter to trigger a brief visual tactile pulse when haptics fire */
  hapticPulseKey?: number;
}

/** Screen-reader wording for each phase. Kept coarse: a ticking countdown would never stop talking. */
const PHASE_ANNOUNCEMENTS: Record<WaveMode, string> = {
  idle: '',
  listening: 'Listening',
  recording: 'Recording speech',
  waiting_pause: '',
  translating: 'Translating',
  speaking: 'Playing translation',
};

export function VoiceStatusAnnouncer({ mode }: { mode: WaveMode }) {
  return (
    <p role="status" className="sr-only">
      {PHASE_ANNOUNCEMENTS[mode]}
    </p>
  );
}

export function SoundWaveVisualizer({
  mode,
  level,
  accent = 'cobalt',
  label,
  sublabel,
  barCount = 24,
  compact = false,
  pauseProgress = 0,
  hapticPulseKey = 0,
}: SoundWaveVisualizerProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!compact || mode === 'idle') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frameId = 0;
    let last = performance.now();

    const speed =
      mode === 'recording'
        ? 0.011
        : mode === 'speaking'
          ? 0.0095
          : mode === 'translating'
            ? 0.008
            : mode === 'waiting_pause'
              ? 0.0055
              : 0.0045;

    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setPhase((prev) => (prev + dt * speed) % (Math.PI * 40));
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [compact, mode]);

  if (!compact) {
    return (
      <div data-testid="sound-wave-visualizer" data-mode={mode}>
        <BroadcastSpectrumAnalyzer
          mode={mode}
          level={level}
          accent={accent}
          label={label}
          sublabel={sublabel}
          pauseProgress={pauseProgress}
          hapticPulseKey={hapticPulseKey}
          height={82}
        />
      </div>
    );
  }

  const samples = synthesizeListeningWaveform(mode, level, phase, Math.max(16, barCount));
  const wavePath = buildCompactSvgWavePath(samples, 64, 18);

  const strokeColor =
    accent === 'light'
      ? mode === 'speaking'
        ? 'text-[#F04E32]'
        : mode === 'recording'
          ? 'text-emerald-400'
          : mode === 'listening'
            ? 'text-emerald-300'
            : 'text-[#8E8C85]'
      : mode === 'speaking'
        ? 'text-[#D9381E] dark:text-[#F04E32]'
        : mode === 'recording'
          ? 'text-[#D9381E] dark:text-[#F04E32]'
          : mode === 'waiting_pause'
            ? 'text-[#B45309] dark:text-[#E5A00D]'
            : mode === 'translating' || mode === 'listening'
              ? 'text-[#15803D] dark:text-emerald-400'
              : 'text-[#9E9B93] dark:text-[#4A4A45]';

  const textColor =
    accent === 'light' ? 'text-[#F3F2EE]' : 'text-[#111110] dark:text-[#F3F2EE]';

  const defaultLabel =
    mode === 'recording'
      ? 'Recording speech'
      : mode === 'waiting_pause'
        ? 'Pause detected'
        : mode === 'translating'
          ? 'Translating'
          : mode === 'speaking'
            ? 'Playing translation'
            : mode === 'listening'
              ? 'Listening for voice'
              : 'Audio ready';

  return (
    <div
      key={hapticPulseKey}
      data-testid="sound-wave-visualizer"
      data-mode={mode}
      className={`inline-flex items-center gap-2.5 ${hapticPulseKey > 0 ? 'animate-haptic-bump' : ''}`}
    >
      <svg
        width="64"
        height="18"
        viewBox="0 0 64 18"
        fill="none"
        aria-hidden="true"
        data-testid="compact-waveform-svg"
        className={`shrink-0 overflow-visible ${strokeColor}`}
      >
        <line
          x1="0"
          y1="9"
          x2="64"
          y2="9"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="0.75"
        />
        {wavePath && (
          <path
            d={wavePath}
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      <span className={`text-xs font-mono font-medium whitespace-nowrap ${textColor}`}>
        {label ?? defaultLabel}
      </span>
    </div>
  );
}
