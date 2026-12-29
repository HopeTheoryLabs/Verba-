export type BufferHealthStatus = 'nominal' | 'standby' | 'advisory' | 'degraded';

export type AudioCaptureEngine = 'AudioWorklet' | 'ScriptProcessor' | 'Standby';

export interface AudioDiagnosticsSnapshot {
  isLive: boolean;
  isTestingMic: boolean;
  /** True while recording/monitoring mic or playing synthesized/translated audio */
  signalActive: boolean;
  /** End-to-end Web Audio + transport latency in milliseconds (null when unknown/offline) */
  latencyMs: number | null;
  /** AudioContext hardware/base latency in ms */
  audioBaseLatencyMs: number | null;
  /** Measured transport/turn RTT in ms when available */
  networkRttMs: number | null;
  /** Buffer health percentage (0-100) */
  bufferHealthPct: number;
  bufferStatus: BufferHealthStatus;
  /** Active input capture sample rate in Hz (e.g., 16000 or 48000) */
  sampleRateHz: number;
  /** Playback output sample rate in Hz (e.g., 24000 or 48000) */
  outputSampleRateHz: number;
  /** Capture processor implementation */
  captureEngine: AudioCaptureEngine;
  /** Number of buffered chunks in playback or gate queue */
  queuedChunks: number;
  /** Measured frame interval jitter in ms */
  jitterMs: number;
  /** Dropped/underrun frame count during current session */
  droppedFrames: number;
  /** Current RMS level in dBFS (-60..0) */
  rmsDbFs: number;
  /** Instantaneous peak level in dBFS (-60..0) */
  peakDbFs: number;
  /** True when peak >= -1.0 dBFS */
  clipping: boolean;
  /** 32-band normalized [0..1] broadcast spectrum bins (60 Hz .. 8 kHz) */
  spectrumBands: number[];
  /** 64-point zero-crossing-triggered time-domain waveform samples [-1..1] */
  waveformSamples: number[];
}

export const SPECTRUM_BAND_COUNT = 32;
export const WAVEFORM_SAMPLE_COUNT = 64;
export const DB_FLOOR = -60;
export const CLIP_THRESHOLD_DB = -1.0;

export const EMPTY_SPECTRUM_BANDS: number[] = Array.from({ length: SPECTRUM_BAND_COUNT }, () => 0);
export const EMPTY_WAVEFORM_SAMPLES: number[] = Array.from(
  { length: WAVEFORM_SAMPLE_COUNT },
  () => 0,
);

export const INITIAL_DIAGNOSTICS_SNAPSHOT: AudioDiagnosticsSnapshot = {
  isLive: false,
  isTestingMic: false,
  signalActive: false,
  latencyMs: null,
  audioBaseLatencyMs: null,
  networkRttMs: null,
  bufferHealthPct: 100,
  bufferStatus: 'standby',
  sampleRateHz: 16_000,
  outputSampleRateHz: 24_000,
  captureEngine: 'Standby',
  queuedChunks: 0,
  jitterMs: 0,
  droppedFrames: 0,
  rmsDbFs: DB_FLOOR,
  peakDbFs: DB_FLOOR,
  clipping: false,
  spectrumBands: EMPTY_SPECTRUM_BANDS,
  waveformSamples: EMPTY_WAVEFORM_SAMPLES,
};

/** Converts normalized linear amplitude [0..1] to dBFS clamped to [-60, 0]. */
export function amplitudeToDbFs(amplitude: number): number {
  if (!Number.isFinite(amplitude) || amplitude <= 0.001) return DB_FLOOR;
  const db = 20 * Math.log10(Math.min(1, amplitude));
  return Math.max(DB_FLOOR, Math.min(0, db));
}

/** Converts dBFS [-60..0] to a normalized meter height [0..1] using broadcast log spacing. */
export function dbFsToMeterRatio(dbFs: number): number {
  if (!Number.isFinite(dbFs) || dbFs <= DB_FLOOR) return 0;
  if (dbFs >= 0) return 1;
  // Broadcast meters allocate slightly more visual resolution to the upper -24..0 dB range.
  const linear = (dbFs - DB_FLOOR) / (0 - DB_FLOOR);
  return Math.max(0, Math.min(1, Math.pow(linear, 1.35)));
}

/** Computes instantaneous peak amplitude [0..1] from a PCM Float32 frame. */
export function computePeakLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  return Math.min(1, peak);
}

/**
 * Broadcast peak-hold ballistics:
 * instant attack, 900ms hold plateau, then smooth -24 dB/s release decay.
 */
export function stepPeakHold(params: {
  currentDb: number;
  prevHoldDb: number;
  holdAgeMs: number;
  dtMs: number;
}): { holdDb: number; holdAgeMs: number } {
  const { currentDb, prevHoldDb, holdAgeMs, dtMs } = params;
  const safeDt = Math.max(0, Math.min(250, dtMs));
  if (currentDb >= prevHoldDb) {
    return { holdDb: currentDb, holdAgeMs: 0 };
  }
  const nextAge = holdAgeMs + safeDt;
  if (nextAge < 900) {
    return { holdDb: prevHoldDb, holdAgeMs: nextAge };
  }
  const decayDb = (safeDt / 1000) * 24;
  return {
    holdDb: Math.max(currentDb, Math.max(DB_FLOOR, prevHoldDb - decayDb)),
    holdAgeMs: nextAge,
  };
}

/**
 * Downsamples raw Web Audio AnalyserNode frequency bytes (0..255) into logarithmically
 * spaced broadcast spectrum bands spanning voice frequencies (~60 Hz to ~8 kHz).
 */
export function extractLogSpectrumFromBytes(
  fftBytes: Uint8Array,
  sampleRateHz: number,
  bandCount = SPECTRUM_BAND_COUNT,
): number[] {
  if (fftBytes.length === 0 || bandCount <= 0) return [];
  const nyquist = Math.max(4000, sampleRateHz / 2);
  const minFreq = 60;
  const maxFreq = Math.min(8000, nyquist * 0.96);
  const binHz = nyquist / fftBytes.length;
  const result = Array.from<number>({ length: bandCount });

  for (let b = 0; b < bandCount; b += 1) {
    const t0 = b / bandCount;
    const t1 = (b + 1) / bandCount;
    const f0 = minFreq * Math.pow(maxFreq / minFreq, t0);
    const f1 = minFreq * Math.pow(maxFreq / minFreq, t1);
    const i0 = Math.max(0, Math.min(fftBytes.length - 1, Math.floor(f0 / binHz)));
    const i1 = Math.max(i0, Math.min(fftBytes.length - 1, Math.ceil(f1 / binHz)));

    let sum = 0;
    let peak = 0;
    const count = i1 - i0 + 1;
    for (let i = i0; i <= i1; i += 1) {
      const v = fftBytes[i] / 255;
      sum += v;
      if (v > peak) peak = v;
    }
    // Blend 65% peak + 35% average so narrow voice formants stay crisp on the console.
    const avg = sum / count;
    result[b] = Math.max(0, Math.min(1, peak * 0.65 + avg * 0.35));
  }
  return result;
}

/**
 * Computes a lightweight Hann-windowed spectral profile directly from Float32 PCM
 * when an AnalyserNode is unavailable (e.g. offline/mock streams or fallback paths).
 */
export function computePcmSpectrumBands(
  samples: Float32Array,
  sampleRateHz: number,
  bandCount = SPECTRUM_BAND_COUNT,
): number[] {
  if (samples.length < 32 || bandCount <= 0) {
    return Array.from({ length: bandCount }, () => 0);
  }
  const n = Math.min(256, samples.length);
  const offset = samples.length - n;
  const minFreq = 80;
  const maxFreq = Math.min(7200, sampleRateHz * 0.45);
  const bands = Array.from<number>({ length: bandCount });

  for (let b = 0; b < bandCount; b += 1) {
    const freq = minFreq * Math.pow(maxFreq / minFreq, b / Math.max(1, bandCount - 1));
    const omega = (2 * Math.PI * freq) / sampleRateHz;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 1) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
      const s = samples[offset + i] * w;
      const angle = omega * i;
      re += s * Math.cos(angle);
      im -= s * Math.sin(angle);
    }
    const mag = (2 * Math.hypot(re, im)) / n;
    const db = amplitudeToDbFs(mag * 4.5);
    bands[b] = dbFsToMeterRatio(db);
  }
  return bands;
}

/**
 * Extracts a zero-crossing-triggered, normalized [-1..1] time-domain waveform
 * from raw PCM samples for stable broadcast oscilloscope rendering.
 */
export function extractWaveformSamples(
  samples: Float32Array,
  pointCount = WAVEFORM_SAMPLE_COUNT,
): number[] {
  if (pointCount <= 0) return [];
  if (samples.length === 0) return Array.from({ length: pointCount }, () => 0);

  // Locate the first rising zero-crossing in the leading half to lock oscilloscope phase
  const triggerSearchEnd = Math.min(samples.length - 1, Math.floor(samples.length * 0.5));
  let startIndex = 0;
  for (let i = 1; i < triggerSearchEnd; i += 1) {
    if (samples[i - 1] <= 0 && samples[i] > 0.004) {
      startIndex = i;
      break;
    }
  }

  const windowLength = Math.max(1, samples.length - startIndex);
  const step = windowLength / pointCount;
  const out = Array.from<number>({ length: pointCount });

  for (let p = 0; p < pointCount; p += 1) {
    const idx = Math.min(samples.length - 1, startIndex + Math.floor(p * step));
    const v = samples[idx];
    out[p] = Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
  }
  return out;
}

/**
 * Evaluates audio buffer health percentage (0..100) and status tier from real session metrics.
 */
export function evaluateBufferHealth(params: {
  isLive: boolean;
  effectiveOffline?: boolean;
  jitterMs: number;
  droppedFrames: number;
  queuedChunks: number;
  reconnectAttempts: number;
}): { percent: number; status: BufferHealthStatus } {
  const { isLive, effectiveOffline = false, jitterMs, droppedFrames, queuedChunks, reconnectAttempts } =
    params;

  if (!isLive) {
    if (effectiveOffline) return { percent: 100, status: 'standby' };
    return { percent: 100, status: 'standby' };
  }

  let score = 100;
  // Penalize capture jitter above 20ms
  if (jitterMs > 20) score -= Math.min(35, Math.round((jitterMs - 20) * 0.6));
  // Penalize dropped/underrun frames
  score -= Math.min(40, droppedFrames * 8);
  // Penalize excessive queue backlog (> 18 buffered chunks ~2.3s)
  if (queuedChunks > 18) score -= Math.min(20, (queuedChunks - 18) * 2);
  // Penalize reconnect instability
  score -= Math.min(35, reconnectAttempts * 15);

  const percent = Math.max(0, Math.min(100, score));
  const status: BufferHealthStatus =
    percent >= 85 ? 'nominal' : percent >= 60 ? 'advisory' : 'degraded';
  return { percent, status };
}

/** Formats sample rate in Hz to concise broadcast telemetry notation (e.g. "48.0 kHz"). */
export function formatSampleRate(hz: number): string {
  if (!Number.isFinite(hz) || hz <= 0) return '—';
  return `${(hz / 1000).toFixed(1)} kHz`;
}

/** Formats latency in ms to concise telemetry notation (e.g. "14 ms" or "—"). */
export function formatLatencyMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—';
  return `${Math.round(ms)} ms`;
}

/** Formats dBFS reading with fixed tabular sign and 1 decimal place (e.g. "-12.4 dB"). */
export function formatDbFs(db: number): string {
  if (!Number.isFinite(db) || db <= DB_FLOOR + 0.5) return '-∞ dB';
  return `${db >= 0 ? '0.0' : db.toFixed(1)} dB`;
}
