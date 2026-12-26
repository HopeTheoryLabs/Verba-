/**
 * Pure PCM audio conversion and signal metering helpers for Gemini Live API
 * (16kHz 16-bit little-endian PCM input, 24kHz 16-bit little-endian PCM output).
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
    const s = clampSample(float32[i]);
    int16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return int16;
}

export function int16ToFloat32Pcm(int16: Int16Array): Float32Array {
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    const v = int16[i];
    float32[i] = v < 0 ? v / 0x8000 : v / 0x7fff;
  }
  return float32;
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
      sum += input[j];
      count += 1;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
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

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSquares += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  // Scale speech RMS (~0.01 - 0.25) into a responsive 0..1 bar meter
  return Math.min(1, Math.max(0, rms * 4));
}

/**
 * Stateful streaming downsampler with a 2nd-order Butterworth low-pass anti-aliasing filter
 * (cutoff at 0.42 * targetSampleRate) and linear fractional interpolation across chunk boundaries.
 * Prevents aliasing distortion and chunk-boundary clicks on browsers like Firefox capturing at 48kHz.
 */
export class StreamingResampler {
  private readonly inputRate: number;
  private readonly targetRate: number;
  private readonly step: number;
  private readonly bypass: boolean;
  private readonly b0: number;
  private readonly b1: number;
  private readonly b2: number;
  private readonly a1: number;
  private readonly a2: number;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private prevFiltered = 0;
  private phase = 0;
  private hasPrev = false;

  constructor(inputSampleRate: number, targetSampleRate: number) {
    this.inputRate = Math.max(1, inputSampleRate);
    this.targetRate = Math.max(1, targetSampleRate);
    this.step = this.inputRate / this.targetRate;
    this.bypass = this.inputRate === this.targetRate;

    if (!this.bypass && this.inputRate > this.targetRate) {
      const cutoff = Math.min(this.targetRate * 0.42, this.inputRate * 0.45);
      const omega = (2 * Math.PI * cutoff) / this.inputRate;
      const sinW = Math.sin(omega);
      const cosW = Math.cos(omega);
      const alpha = sinW / (2 * Math.SQRT1_2); // Q = 1/sqrt(2) Butterworth
      const a0 = 1 + alpha;
      this.b0 = (1 - cosW) / 2 / a0;
      this.b1 = (1 - cosW) / a0;
      this.b2 = (1 - cosW) / 2 / a0;
      this.a1 = (-2 * cosW) / a0;
      this.a2 = (1 - alpha) / a0;
    } else {
      this.b0 = 1;
      this.b1 = 0;
      this.b2 = 0;
      this.a1 = 0;
      this.a2 = 0;
    }
  }

  process(input: Float32Array): Float32Array {
    if (input.length === 0) return new Float32Array(0);
    if (this.bypass) return new Float32Array(input);

    const filtered = new Float32Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const x0 = input[i];
      const y0 =
        this.b0 * x0 + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x0;
      this.y2 = this.y1;
      this.y1 = y0;
      filtered[i] = y0;
    }

    const out: number[] = [];
    let pos = this.phase;
    while (pos < filtered.length) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = idx === 0 && this.hasPrev ? this.prevFiltered : filtered[Math.max(0, idx)];
      const s1 = filtered[Math.min(filtered.length - 1, idx + 1)];
      out.push(s0 + (s1 - s0) * frac);
      pos += this.step;
    }

    this.phase = pos - filtered.length;
    this.prevFiltered = filtered[filtered.length - 1];
    this.hasPrev = true;
    return Float32Array.from(out);
  }

  processToBase64Pcm16(input: Float32Array): string {
    return int16ToBase64(float32ToInt16Pcm(this.process(input)));
  }
}

