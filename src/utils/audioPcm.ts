/**
 * Pure PCM audio DSP, anti-aliased resampling, and signal metering helpers
 * for Gemini Live API (16kHz 16-bit LE PCM input, 24kHz 16-bit LE PCM output).
 */

export function clampSample(sample: number): number {
  if (Number.isNaN(sample)) return 0;
  if (sample > 1) return 1;
  if (sample < -1) return -1;
  return sample;
}

export function float32ToInt16Pcm(float32: Float32Array): Int16Array {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const s = clampSample(float32[i] ?? 0);
    int16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return int16;
}

export function int16ToFloat32Pcm(int16: Int16Array): Float32Array {
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    const v = int16[i] ?? 0;
    float32[i] = v < 0 ? v / 0x8000 : v / 0x7fff;
  }
  return float32;
}

/**
 * 2nd-order Butterworth low-pass biquad filter state for anti-aliasing before decimation.
 */
class BiquadLowPass {
  private readonly b0: number;
  private readonly b1: number;
  private readonly b2: number;
  private readonly a1: number;
  private readonly a2: number;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  constructor(sampleRate: number, cutoffHz: number) {
    const nyquist = sampleRate * 0.5;
    const clampedCutoff = Math.max(200, Math.min(nyquist * 0.9, cutoffHz));
    const omega = (2 * Math.PI * clampedCutoff) / sampleRate;
    const sinW = Math.sin(omega);
    const cosW = Math.cos(omega);
    const q = Math.SQRT1_2; // Butterworth Q = 0.7071
    const alpha = sinW / (2 * q);

    const a0 = 1 + alpha;
    this.b0 = ((1 - cosW) / 2) / a0;
    this.b1 = (1 - cosW) / a0;
    this.b2 = ((1 - cosW) / 2) / a0;
    this.a1 = (-2 * cosW) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(input: Float32Array): Float32Array {
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const x0 = input[i] ?? 0;
      const y0 =
        this.b0 * x0 +
        this.b1 * this.x1 +
        this.b2 * this.x2 -
        this.a1 * this.y1 -
        this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x0;
      this.y2 = this.y1;
      this.y1 = y0;
      out[i] = y0;
    }
    return out;
  }

  reset(): void {
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }
}

/**
 * Stateful anti-aliased streaming resampler that maintains filter and fractional
 * phase continuity across consecutive PCM audio frames (e.g. 48kHz/44.1kHz -> 16kHz).
 */
export class StreamingResampler {
  private readonly inputRate: number;
  private readonly targetRate: number;
  private readonly ratio: number;
  private readonly filter: BiquadLowPass | null;
  private phase = 0;
  private lastSample = 0;
  private hasLastSample = false;

  constructor(inputSampleRate: number, targetSampleRate = 16000) {
    this.inputRate = Math.max(1, inputSampleRate);
    this.targetRate = Math.max(1, targetSampleRate);
    this.ratio = this.inputRate / this.targetRate;
    // Apply anti-aliasing low-pass at 0.45 * targetSampleRate when downsampling
    this.filter =
      this.inputRate > this.targetRate
        ? new BiquadLowPass(this.inputRate, this.targetRate * 0.45)
        : null;
  }

  process(input: Float32Array): Float32Array {
    if (input.length === 0) return new Float32Array(0);
    if (this.inputRate === this.targetRate) {
      return new Float32Array(input);
    }

    const filtered = this.filter ? this.filter.process(input) : input;
    const output: number[] = [];

    let pos = this.phase;
    while (pos < filtered.length) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 =
        idx < 0
          ? this.hasLastSample
            ? this.lastSample
            : (filtered[0] ?? 0)
          : (filtered[idx] ?? 0);
      const s1 = filtered[Math.min(filtered.length - 1, idx + 1)] ?? s0;
      output.push(s0 + (s1 - s0) * frac);
      pos += this.ratio;
    }

    this.phase = pos - filtered.length;
    this.lastSample = filtered[filtered.length - 1] ?? 0;
    this.hasLastSample = true;

    return Float32Array.from(output);
  }

  reset(): void {
    this.filter?.reset();
    this.phase = 0;
    this.lastSample = 0;
    this.hasLastSample = false;
  }
}

export function downsampleFloat32(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number,
): Float32Array {
  if (targetSampleRate <= 0 || inputSampleRate <= 0) {
    return new Float32Array(0);
  }
  if (inputSampleRate === targetSampleRate || input.length === 0) {
    return new Float32Array(input);
  }
  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j] ?? 0;
      count += 1;
    }
    const fallback = input[Math.min(start, input.length - 1)] ?? 0;
    result[i] = count > 0 ? sum / count : fallback;
  }
  return result;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function int16ToBase64(int16: Int16Array): string {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  return bytesToBase64(bytes);
}

export function base64ToInt16(base64: string): Int16Array {
  const bytes = base64ToBytes(base64);
  const evenByteLength = bytes.byteLength - (bytes.byteLength % 2);
  const aligned = new Uint8Array(evenByteLength);
  aligned.set(bytes.subarray(0, evenByteLength));
  return new Int16Array(aligned.buffer);
}

export function float32ToBase64Pcm16(
  float32: Float32Array,
  inputSampleRate = 16000,
  targetSampleRate = 16000,
): string {
  const resampled = downsampleFloat32(float32, inputSampleRate, targetSampleRate);
  const int16 = float32ToInt16Pcm(resampled);
  return int16ToBase64(int16);
}

export function computeRawRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i] ?? 0;
    sumSquares += s * s;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export function computeRmsLevel(samples: Float32Array): number {
  const rms = computeRawRms(samples);
  // Scale speech RMS (~0.01 - 0.25) into a responsive 0..1 bar meter
  return Math.min(1, Math.max(0, rms * 4));
}

/**
 * Estimates whether a frame has human-speech-like zero-crossing characteristics
 * (distinguishes voiced speech from steady high-frequency hiss or DC rumble).
 */
export function computeZeroCrossingRate(samples: Float32Array): number {
  if (samples.length < 2) return 0;
  let crossings = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1] ?? 0;
    const curr = samples[i] ?? 0;
    if ((prev >= 0 && curr < 0) || (prev < 0 && curr >= 0)) {
      crossings += 1;
    }
  }
  return crossings / (samples.length - 1);
}
