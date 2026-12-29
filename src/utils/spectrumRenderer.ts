import { dbFsToMeterRatio, SPECTRUM_BAND_COUNT } from './audioDiagnostics';

const FREQ_AXIS_TICKS = [
  { pos: 0.02, label: '60' },
  { pos: 0.2, label: '200' },
  { pos: 0.42, label: '600' },
  { pos: 0.62, label: '1.6k' },
  { pos: 0.82, label: '4k' },
  { pos: 0.98, label: '8k' },
];

const DB_GRID_MARKS = [0, -12, -24, -48];
const METER_SCALE_MARKS = [0, -12, -24, -48];

/** Generates realistic voice-formant shaped bands when playback level exists without raw FFT bins. */
export function synthesizeVoiceFormantBands(level: number, phase: number, count: number): number[] {
  const out = Array.from<number>({ length: count });
  const clamped = Math.max(0, Math.min(1, level));
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    const f1 = Math.exp(-Math.pow((t - 0.22) / 0.14, 2));
    const f2 = 0.78 * Math.exp(-Math.pow((t - 0.52) / 0.16, 2));
    const f3 = 0.44 * Math.exp(-Math.pow((t - 0.78) / 0.14, 2));
    const mod = 0.65 + 0.35 * Math.sin(phase * (1.2 + i * 0.13) + i * 0.72);
    out[i] = Math.max(0, Math.min(1, clamped * (0.25 + f1 + f2 + f3) * mod));
  }
  return out;
}

export interface SpectrumDrawParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  isDark: boolean;
  isSpeaking: boolean;
  bands: Float32Array;
  bandPeaks: Float32Array;
  rmsRatio: number;
  holdDb: number;
}

/** Draws one DPR-scaled frame of the 32-band broadcast frequency spectrum + calibrated peak dBFS meter. */
export function drawBroadcastSpectrumFrame({
  ctx,
  width,
  height,
  isDark,
  isSpeaking,
  bands,
  bandPeaks,
  rmsRatio,
  holdDb,
}: SpectrumDrawParams): void {
  const bg = isDark ? '#0E0E0D' : '#E7E4DC';
  const gridColor = isDark ? 'rgba(243, 242, 238, 0.08)' : 'rgba(17, 17, 16, 0.09)';
  const dividerColor = isDark ? '#2A2A27' : '#C8C5BC';
  const axisText = isDark ? '#8E8C85' : '#66645E';
  const unlitSeg = isDark ? 'rgba(243, 242, 238, 0.06)' : 'rgba(17, 17, 16, 0.07)';
  const nominalCol = isSpeaking
    ? isDark
      ? '#F3F2EE'
      : '#1C1C1A'
    : isDark
      ? '#34D399'
      : '#15803D';
  const amberCol = isDark ? '#E5A00D' : '#B45309';
  const hotCol = isDark ? '#F04E32' : '#D9381E';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const leftAxisW = 24;
  const meterPanelW = Math.max(58, Math.min(72, Math.round(width * 0.17)));
  const specLeft = leftAxisW + 4;
  const specWidth = Math.max(120, width - specLeft - meterPanelW - 10);
  const topPad = 8;
  const bottomAxisH = 16;
  const plotH = Math.max(36, height - topPad - bottomAxisH);

  // Horizontal dB graticule lines
  ctx.font = '500 8.5px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const dbMark of DB_GRID_MARKS) {
    const ratio = dbFsToMeterRatio(dbMark);
    const y = topPad + plotH * (1 - ratio);
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(specLeft, Math.round(y) + 0.5);
    ctx.lineTo(specLeft + specWidth, Math.round(y) + 0.5);
    ctx.stroke();

    ctx.fillStyle = axisText;
    ctx.fillText(`${dbMark}`, leftAxisW, y);
  }

  // 32-band segmented broadcast spectrum columns
  const colGap = 2;
  const colW = Math.max(2, (specWidth - colGap * (SPECTRUM_BAND_COUNT - 1)) / SPECTRUM_BAND_COUNT);
  const segPitch = 4.5;
  const segH = 3;
  const segCount = Math.max(6, Math.floor(plotH / segPitch));

  for (let i = 0; i < SPECTRUM_BAND_COUNT; i += 1) {
    const x = specLeft + i * (colW + colGap);
    const val = bands[i];
    const peakVal = bandPeaks[i];
    const litSegs = Math.round(val * segCount);

    for (let s = 0; s < segCount; s += 1) {
      const segFrac = (s + 1) / segCount;
      const y = topPad + plotH - (s + 1) * segPitch + (segPitch - segH);
      if (s < litSegs) {
        ctx.fillStyle = segFrac >= 0.86 ? hotCol : segFrac >= 0.68 ? amberCol : nominalCol;
      } else {
        ctx.fillStyle = unlitSeg;
      }
      ctx.fillRect(x, y, colW, segH);
    }

    // Falling peak-hold cap
    if (peakVal > 0.03) {
      const peakY = Math.max(topPad, topPad + plotH * (1 - peakVal) - 1);
      ctx.fillStyle = peakVal >= 0.86 ? hotCol : isDark ? '#F3F2EE' : '#111110';
      ctx.fillRect(x, peakY, colW, 1.75);
    }
  }

  // Frequency axis ticks
  ctx.fillStyle = axisText;
  ctx.textBaseline = 'top';
  for (const tick of FREQ_AXIS_TICKS) {
    ctx.textAlign = tick.pos <= 0.05 ? 'left' : tick.pos >= 0.95 ? 'right' : 'center';
    ctx.fillText(tick.label, specLeft + specWidth * tick.pos, topPad + plotH + 4);
  }

  // Vertical panel divider
  const divX = Math.round(specLeft + specWidth + 6) + 0.5;
  ctx.strokeStyle = dividerColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(divX, 4);
  ctx.lineTo(divX, height - 4);
  ctx.stroke();

  // Calibrated Broadcast Peak dB Meter (Right Panel)
  const meterX = divX + 8;
  const meterBarW = 14;
  const meterScaleX = meterX + meterBarW + 5;

  ctx.fillStyle = unlitSeg;
  ctx.fillRect(meterX, topPad, meterBarW, plotH);

  const rmsSegs = Math.round(rmsRatio * segCount);
  for (let s = 0; s < segCount; s += 1) {
    const segFrac = (s + 1) / segCount;
    const y = topPad + plotH - (s + 1) * segPitch + (segPitch - segH);
    ctx.fillStyle =
      s < rmsSegs
        ? segFrac >= 0.86
          ? hotCol
          : segFrac >= 0.68
            ? amberCol
            : nominalCol
        : unlitSeg;
    ctx.fillRect(meterX, y, meterBarW, segH);
  }

  // Peak-Hold hairline indicator
  const holdRatio = dbFsToMeterRatio(holdDb);
  if (holdRatio > 0.02) {
    const holdY = Math.max(topPad, topPad + plotH * (1 - holdRatio) - 1);
    ctx.fillStyle = holdDb >= -6 ? hotCol : isDark ? '#F3F2EE' : '#111110';
    ctx.fillRect(meterX - 1, holdY, meterBarW + 2, 2);
  }

  // Amber headroom reference tick at -6 dBFS
  const headroomY = Math.round(topPad + plotH * (1 - dbFsToMeterRatio(-6))) + 0.5;
  ctx.strokeStyle = amberCol;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(meterX + meterBarW + 1, headroomY);
  ctx.lineTo(meterX + meterBarW + 5, headroomY);
  ctx.stroke();

  // Scale ticks beside dB meter
  ctx.fillStyle = axisText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const mark of METER_SCALE_MARKS) {
    const y = topPad + plotH * (1 - dbFsToMeterRatio(mark));
    ctx.fillText(`${mark}`, meterScaleX, y);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = axisText;
  ctx.fillText('dBFS', meterX, topPad + plotH + 4);
}
