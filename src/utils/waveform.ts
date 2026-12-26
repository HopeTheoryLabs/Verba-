/**
 * Pure deterministic waveform generator for the animated sound wave visualizer.
 * Returns normalized heights in [0.18, 1.0] for each bar.
 */
export function generateWaveBarHeights(
  level: number,
  barCount = 12,
  phase = 0,
): number[] {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  const count = Math.max(3, Math.min(32, Math.floor(barCount)));
  const bars: number[] = [];
  const center = (count - 1) / 2;

  for (let i = 0; i < count; i += 1) {
    const distFromCenter = Math.abs(i - center) / Math.max(1, center);
    const envelope = 1 - distFromCenter * 0.45;
    const wave = 0.5 + 0.5 * Math.sin(phase + i * 0.72);
    const dynamicHeight = 0.18 + clamped * envelope * (0.45 + 0.55 * wave) * 0.82;
    bars.push(Number(Math.min(1, Math.max(0.18, dynamicHeight)).toFixed(3)));
  }
  return bars;
}
