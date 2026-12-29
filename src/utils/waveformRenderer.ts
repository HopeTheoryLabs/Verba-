import type { WaveMode } from '../components/SoundWaveVisualizer';
import { WAVEFORM_SAMPLE_COUNT } from './audioDiagnostics';

/**
 * Generates a realistic Hann-windowed speech/listening time-domain waveform
 * when a session is active without raw Web Audio PCM frames (e.g. standby listening ripple or browser TTS).
 */
export function synthesizeListeningWaveform(
  mode: WaveMode,
  level: number,
  phase: number,
  count = WAVEFORM_SAMPLE_COUNT,
): number[] {
  const out = Array.from<number>({ length: count });
  if (mode === 'idle') {
    out.fill(0);
    return out;
  }

  const baseAmp =
    mode === 'recording'
      ? Math.max(0.28, Math.min(0.92, level * 1.45))
      : mode === 'speaking'
        ? Math.max(0.36, Math.min(0.88, level * 1.3))
        : mode === 'waiting_pause'
          ? 0.2
          : mode === 'translating'
            ? 0.24
            : Math.max(0.11, Math.min(0.45, level * 1.15));

  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    // Smooth window taper at edges so the trace anchors cleanly to the oscilloscope bezel
    const env = Math.sin(Math.PI * t);
    const carrier =
      Math.sin(t * Math.PI * 6 + phase * 1.4) * 0.56 +
      Math.sin(t * Math.PI * 13 - phase * 2.1) * 0.28 +
      Math.sin(t * Math.PI * 23 + phase * 3.0) * 0.16;
    out[i] = Math.max(-1, Math.min(1, carrier * env * baseAmp));
  }
  return out;
}

/**
 * Builds an SVG quadratic-smoothed waveform path string for compact inline/Dual-View indicators.
 */
export function buildCompactSvgWavePath(
  samples: readonly number[],
  width: number,
  height: number,
): string {
  if (samples.length < 2 || width <= 0 || height <= 0) return '';
  const midY = height / 2;
  const ampY = height * 0.42;
  const stepX = width / (samples.length - 1);

  const pts = samples.map((s, idx) => ({
    x: idx * stepX,
    y: midY - Math.max(-1, Math.min(1, s)) * ampY,
  }));

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const midPx = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const midPy = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${midPx} ${midPy}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export interface WaveformDrawParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  isDark: boolean;
  mode: WaveMode;
  signalActive: boolean;
  samples: Float32Array;
  ghostSamples: Float32Array;
}

function resolveTracePalette(mode: WaveMode, signalActive: boolean, isDark: boolean) {
  if (mode === 'recording' || (signalActive && mode === 'idle')) {
    return {
      stroke: isDark ? '#F04E32' : '#D9381E',
      ghost: isDark ? 'rgba(240, 78, 50, 0.28)' : 'rgba(217, 56, 30, 0.22)',
      fill: isDark ? 'rgba(240, 78, 50, 0.14)' : 'rgba(217, 56, 30, 0.11)',
    };
  }
  if (mode === 'listening' || mode === 'translating') {
    return {
      stroke: isDark ? '#34D399' : '#15803D',
      ghost: isDark ? 'rgba(52, 211, 153, 0.25)' : 'rgba(21, 128, 61, 0.2)',
      fill: isDark ? 'rgba(52, 211, 153, 0.13)' : 'rgba(21, 128, 61, 0.1)',
    };
  }
  if (mode === 'waiting_pause') {
    return {
      stroke: isDark ? '#E5A00D' : '#B45309',
      ghost: isDark ? 'rgba(229, 160, 13, 0.25)' : 'rgba(180, 83, 9, 0.2)',
      fill: isDark ? 'rgba(229, 160, 13, 0.12)' : 'rgba(180, 83, 9, 0.1)',
    };
  }
  if (mode === 'speaking') {
    return {
      stroke: isDark ? '#F3F2EE' : '#171715',
      ghost: isDark ? 'rgba(243, 242, 238, 0.24)' : 'rgba(23, 23, 21, 0.18)',
      fill: isDark ? 'rgba(243, 242, 238, 0.11)' : 'rgba(23, 23, 21, 0.08)',
    };
  }
  return {
    stroke: isDark ? '#5A5852' : '#9B988F',
    ghost: 'transparent',
    fill: 'transparent',
  };
}

function traceSmoothSpline(
  ctx: CanvasRenderingContext2D,
  samples: Float32Array,
  left: number,
  plotW: number,
  midY: number,
  ampY: number,
): void {
  const n = samples.length;
  if (n < 2) return;
  const stepX = plotW / (n - 1);

  ctx.moveTo(left, midY - samples[0] * ampY);
  for (let i = 1; i < n - 1; i += 1) {
    const x1 = left + i * stepX;
    const y1 = midY - samples[i] * ampY;
    const x2 = left + (i + 1) * stepX;
    const y2 = midY - samples[i + 1] * ampY;
    ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
  }
  ctx.lineTo(left + plotW, midY - samples[n - 1] * ampY);
}

/** Draws one DPR-scaled frame of the calibrated time-domain broadcast oscilloscope waveform. */
export function drawLiveWaveformFrame({
  ctx,
  width,
  height,
  isDark,
  mode,
  signalActive,
  samples,
  ghostSamples,
}: WaveformDrawParams): void {
  const bg = isDark ? '#0E0E0D' : '#E7E4DC';
  const gridCol = isDark ? 'rgba(243, 242, 238, 0.07)' : 'rgba(17, 17, 16, 0.08)';
  const centerLineCol = isDark ? 'rgba(243, 242, 238, 0.16)' : 'rgba(17, 17, 16, 0.16)';
  const axisCol = isDark ? '#787670' : '#6B6963';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const leftPad = 28;
  const rightPad = 10;
  const plotW = Math.max(80, width - leftPad - rightPad);
  const midY = Math.round(height / 2) + 0.5;
  const ampY = Math.max(12, height * 0.4);

  // Vertical time-division graticule (8 divisions)
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = 1;
  for (let d = 0; d <= 8; d += 1) {
    const x = Math.round(leftPad + (plotW * d) / 8) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, height - 4);
    ctx.stroke();
  }

  // Horizontal ±0.5 reference lines
  for (const frac of [-0.5, 0.5]) {
    const y = Math.round(midY - frac * ampY) + 0.5;
    ctx.beginPath();
    ctx.moveTo(leftPad, y);
    ctx.lineTo(leftPad + plotW, y);
    ctx.stroke();
  }

  // Zero-crossing center baseline
  ctx.strokeStyle = centerLineCol;
  ctx.beginPath();
  ctx.moveTo(leftPad, midY);
  ctx.lineTo(leftPad + plotW, midY);
  ctx.stroke();

  // Compact left axis markings (+1 / 0 / -1)
  ctx.fillStyle = axisCol;
  ctx.font = '500 8px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('+1', leftPad - 5, midY - ampY * 0.85);
  ctx.fillText('0', leftPad - 5, midY);
  ctx.fillText('-1', leftPad - 5, midY + ampY * 0.85);

  const palette = resolveTracePalette(mode, signalActive, isDark);

  // Phosphor-persistence trailing ghost trace
  if (palette.ghost !== 'transparent') {
    ctx.beginPath();
    traceSmoothSpline(ctx, ghostSamples, leftPad, plotW, midY, ampY);
    ctx.strokeStyle = palette.ghost;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Filled waveform envelope ribbon back to center baseline
  if (palette.fill !== 'transparent') {
    ctx.beginPath();
    traceSmoothSpline(ctx, samples, leftPad, plotW, midY, ampY);
    ctx.lineTo(leftPad + plotW, midY);
    ctx.lineTo(leftPad, midY);
    ctx.closePath();
    ctx.fillStyle = palette.fill;
    ctx.fill();
  }

  // Crisp foreground oscilloscope waveform trace
  ctx.beginPath();
  traceSmoothSpline(ctx, samples, leftPad, plotW, midY, ampY);
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = mode === 'idle' && !signalActive ? 1.1 : 1.75;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // Trigger lock diamond indicator at left baseline when active
  if (signalActive || mode !== 'idle') {
    ctx.fillStyle = palette.stroke;
    ctx.fillRect(leftPad - 2, midY - 2, 4, 4);
  }
}
