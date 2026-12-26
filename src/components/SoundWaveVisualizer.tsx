import { useEffect, useState } from 'react';
import { generateWaveBarHeights } from '../utils/offlinePacks';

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
  barCount = 18,
  compact = false,
  pauseProgress = 0,
  hapticPulseKey = 0,
}: SoundWaveVisualizerProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (mode === 'idle') return;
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
  }, [mode]);

  const effectiveLevel =
    mode === 'idle'
      ? 0
      : mode === 'recording'
        ? Math.max(0.36, Math.min(1, level * 1.45))
        : mode === 'speaking'
          ? Math.max(0.5, Math.min(1, level * 1.3))
          : mode === 'translating'
            ? 0.34
            : mode === 'waiting_pause'
              ? 0.24
              : 0.18;

  const heights = generateWaveBarHeights(effectiveLevel, barCount, phase);

  const barColor =
    accent === 'light'
      ? mode === 'speaking'
        ? 'bg-[#d9ac48]'
        : mode === 'recording'
          ? 'bg-emerald-300'
          : 'bg-slate-400'
      : mode === 'speaking'
        ? 'bg-[#c59633] dark:bg-[#d9ac48]'
        : mode === 'recording'
          ? 'bg-[#0b1220] dark:bg-slate-100'
          : mode === 'waiting_pause'
            ? 'bg-amber-600 dark:bg-amber-400'
            : mode === 'translating'
              ? 'bg-emerald-600 dark:bg-emerald-400'
              : mode === 'listening'
                ? 'bg-slate-500 dark:bg-slate-400'
                : 'bg-slate-300 dark:bg-slate-600';

  const dotColor =
    mode === 'speaking'
      ? 'bg-[#c59633] dark:bg-[#d9ac48]'
      : mode === 'recording'
        ? 'bg-red-500'
        : mode === 'waiting_pause'
          ? 'bg-amber-500 dark:bg-amber-400'
          : mode === 'translating'
            ? 'bg-emerald-600 dark:bg-emerald-400'
            : mode === 'listening'
              ? 'bg-[#0b1220] dark:bg-slate-200'
              : 'bg-slate-300 dark:bg-slate-600';

  const textColor =
    accent === 'light' ? 'text-slate-100' : 'text-slate-800 dark:text-slate-100';
  const subColor =
    accent === 'light' ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400';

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

  const isLiveAnimated = mode !== 'idle';

  if (compact) {
    return (
      <div
        key={hapticPulseKey}
        data-testid="sound-wave-visualizer"
        data-mode={mode}
        className={`inline-flex items-center gap-2.5 ${hapticPulseKey > 0 ? 'animate-haptic-bump rounded-lg' : ''}`}
      >
        <div className="flex items-center gap-[2.5px] h-5" aria-hidden="true">
          {heights.map((h, idx) => (
            <span
              key={idx}
              className={`w-[3px] h-full rounded-full origin-center transition-transform duration-75 ${barColor}`}
              style={{ transform: `scaleY(${Math.max(0.14, h)})` }}
            />
          ))}
        </div>
        <span className={`text-xs font-medium whitespace-nowrap ${textColor}`}>
          {label ?? defaultLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      key={hapticPulseKey}
      data-testid="sound-wave-visualizer"
      data-mode={mode}
      className={`rounded-xl border px-4 py-3 transition-colors ${
        accent === 'light'
          ? 'bg-slate-900/70 border-slate-700/80'
          : mode === 'speaking'
            ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
            : mode === 'recording'
              ? 'bg-slate-50 dark:bg-[#141f35] border-slate-300 dark:border-slate-700'
              : mode === 'waiting_pause'
                ? 'bg-amber-50/50 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/30'
                : 'bg-slate-50/70 dark:bg-[#141f35]/90 border-slate-200/80 dark:border-slate-800'
      } ${hapticPulseKey > 0 ? 'animate-haptic-bump' : ''}`}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex items-center justify-center w-3 h-3 shrink-0">
            {isLiveAnimated && (
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full ${dotColor} animate-acoustic-ping`}
              />
            )}
            <span aria-hidden="true" className={`relative w-2.5 h-2.5 rounded-full ${dotColor}`} />
          </div>
          <div className="min-w-0">
            <p className={`text-xs font-semibold leading-tight truncate ${textColor}`}>
              {label ?? defaultLabel}
            </p>
            {sublabel && (
              <p className={`text-[11px] leading-tight truncate mt-0.5 ${subColor}`}>{sublabel}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-[3px] h-8 shrink-0" aria-hidden="true">
          {heights.map((h, idx) => (
            <span
              key={idx}
              className={`w-[3px] h-full rounded-full origin-center transition-transform duration-75 ${barColor} ${
                idx < 3 || idx >= heights.length - 3 ? 'hidden sm:block' : ''
              }`}
              style={{ transform: `scaleY(${Math.max(0.14, h)})` }}
            />
          ))}
        </div>
      </div>

      {mode === 'waiting_pause' && (
        <div
          aria-hidden="true"
          className="mt-2.5 h-1.5 w-full rounded-full bg-amber-100 dark:bg-amber-950/70 overflow-hidden"
        >
          <div
            className="h-full bg-[#c59633] dark:bg-[#d9ac48] transition-all duration-100 rounded-full"
            style={{ width: `${Math.round(Math.min(1, Math.max(0.05, pauseProgress)) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
