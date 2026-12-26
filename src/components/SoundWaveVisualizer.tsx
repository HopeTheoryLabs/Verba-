import { useEffect, useRef, type RefObject } from 'react';
import { generateWaveBarHeights } from '../utils/waveform';

export type WaveMode =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'waiting_pause'
  | 'translating'
  | 'speaking';

interface SoundWaveVisualizerProps {
  mode: WaveMode;
  /** Mutable ref to current 0..1 audio level — drives 60fps animation with 0 React re-renders. */
  levelRef?: RefObject<number>;
  /** Static fallback level when levelRef is not provided. */
  level?: number;
  accent?: 'cobalt' | 'amber' | 'light';
  label?: string;
  sublabel?: string;
  barCount?: number;
  compact?: boolean;
  /** 0..1 progress of silence pause countdown when mode === 'waiting_pause' */
  pauseProgress?: number;
  /** Incrementing counter to trigger a subtle tactile pulse via Web Animations API (no remount). */
  hapticPulseKey?: number;
}

export function SoundWaveVisualizer({
  mode,
  levelRef,
  level = 0,
  accent = 'cobalt',
  label,
  sublabel,
  barCount = 18,
  compact = false,
  pauseProgress = 0,
  hapticPulseKey = 0,
}: SoundWaveVisualizerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const staticLevelRef = useRef(level);

  useEffect(() => {
    staticLevelRef.current = level;
  }, [level]);

  // Tactile visual pulse via Web Animations API — never unmounts/remounts the component!
  useEffect(() => {
    if (hapticPulseKey <= 0 || !containerRef.current) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof containerRef.current.animate !== 'function') return;

    containerRef.current.animate(
      [
        { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(197, 150, 51, 0.45)' },
        { transform: 'scale(0.99)', boxShadow: '0 0 0 5px rgba(197, 150, 51, 0.16)', offset: 0.35 },
        { transform: 'scale(1)', boxShadow: '0 0 0 10px rgba(197, 150, 51, 0)' },
      ],
      { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }, [hapticPulseKey]);

  // Zero-re-render 60fps imperative DOM transform loop respecting prefers-reduced-motion
  useEffect(() => {
    const applyBarHeights = (phase: number) => {
      const rawLevel = levelRef ? levelRef.current : staticLevelRef.current;
      const effectiveLevel =
        mode === 'idle'
          ? 0
          : mode === 'recording'
            ? Math.max(0.36, Math.min(1, rawLevel * 1.45))
            : mode === 'speaking'
              ? Math.max(0.5, Math.min(1, rawLevel * 1.3))
              : mode === 'translating'
                ? 0.34
                : mode === 'waiting_pause'
                  ? 0.24
                  : 0.18;

      const heights = generateWaveBarHeights(effectiveLevel, barCount, phase);
      for (let i = 0; i < heights.length; i += 1) {
        const el = barRefs.current[i];
        const h = heights[i] ?? 0.18;
        if (el) {
          el.style.transform = `scaleY(${Math.max(0.14, h)})`;
        }
      }
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (mode === 'idle' || prefersReduced) {
      applyBarHeights(0);
      return;
    }

    let frameId = 0;
    let phase = 0;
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
      phase = (phase + dt * speed) % (Math.PI * 40);
      applyBarHeights(phase);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [mode, barCount, levelRef]);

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
  const indices = Array.from({ length: barCount }, (_, i) => i);

  if (compact) {
    return (
      <div
        ref={containerRef}
        data-testid="sound-wave-visualizer"
        data-mode={mode}
        className="inline-flex items-center gap-2.5 rounded-lg"
      >
        <div className="flex items-center gap-[2.5px] h-5" aria-hidden="true">
          {indices.map((idx) => (
            <span
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              className={`w-[3px] h-full rounded-full origin-center will-change-transform ${barColor}`}
              style={{ transform: 'scaleY(0.18)' }}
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
      ref={containerRef}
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
      }`}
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
          {indices.map((idx) => (
            <span
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              className={`w-[3px] h-full rounded-full origin-center will-change-transform ${barColor} ${
                idx < 3 || idx >= barCount - 3 ? 'hidden sm:block' : ''
              }`}
              style={{ transform: 'scaleY(0.18)' }}
            />
          ))}
        </div>
      </div>

      {mode === 'waiting_pause' && (
        <div
          role="progressbar"
          aria-label="Speech pause countdown"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(1, Math.max(0, pauseProgress)) * 100)}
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
