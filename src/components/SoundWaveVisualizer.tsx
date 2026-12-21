import { useEffect, useState } from 'react';
import { generateWaveBarHeights } from '../utils/offlinePacks';

export type WaveMode = 'idle' | 'listening' | 'speaking';

interface SoundWaveVisualizerProps {
  mode: WaveMode;
  level: number;
  accent?: 'cobalt' | 'amber' | 'light';
  label?: string;
  barCount?: number;
  compact?: boolean;
}

export function SoundWaveVisualizer({
  mode,
  level,
  accent = 'cobalt',
  label,
  barCount = 14,
  compact = false,
}: SoundWaveVisualizerProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (mode === 'idle') return;
    let frameId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setPhase((prev) => (prev + dt * (mode === 'listening' ? 0.009 : 0.0075)) % (Math.PI * 20));
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [mode]);

  const effectiveLevel =
    mode === 'idle' ? 0 : mode === 'speaking' ? Math.max(0.55, level) : Math.max(0.28, level);
  const heights = generateWaveBarHeights(effectiveLevel, barCount, phase);

  const barColor =
    accent === 'light'
      ? mode === 'speaking'
        ? 'bg-emerald-300'
        : 'bg-blue-300'
      : accent === 'amber'
        ? mode === 'speaking'
          ? 'bg-amber-600'
          : 'bg-amber-700'
        : mode === 'speaking'
          ? 'bg-emerald-600'
          : 'bg-blue-700';

  const textColor =
    accent === 'light' ? 'text-slate-200' : 'text-slate-700';

  const defaultLabel =
    mode === 'listening'
      ? 'Listening live'
      : mode === 'speaking'
        ? 'Speaking translation'
        : 'Audio ready';

  return (
    <div
      data-testid="sound-wave-visualizer"
      data-mode={mode}
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-3 ${compact ? 'py-0.5' : 'px-3.5 py-2 rounded-xl border border-slate-200/80 bg-white/90'}`}
    >
      <div
        className={`flex items-center gap-[3px] ${compact ? 'h-5' : 'h-7'}`}
        aria-hidden="true"
      >
        {heights.map((h, idx) => (
          <span
            key={idx}
            className={`w-[3px] h-full rounded-full origin-center transition-transform duration-75 ${barColor}`}
            style={{ transform: `scaleY(${h})` }}
          />
        ))}
      </div>
      <span className={`text-xs font-medium whitespace-nowrap ${textColor}`}>
        {label ?? defaultLabel}
      </span>
    </div>
  );
}
