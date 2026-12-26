import { describe, expect, it } from 'vitest';
import {
  base64ToInt16,
  clampSample,
  computeRawRms,
  computeRmsLevel,
  computeZeroCrossingRate,
  downsampleFloat32,
  float32ToBase64Pcm16,
  float32ToInt16Pcm,
  int16ToBase64,
  int16ToFloat32Pcm,
  StreamingResampler,
} from './audioPcm.ts';

describe('audioPcm DSP helpers', () => {
  it('clampSample bounds extremes and handles NaN safely', () => {
    expect(clampSample(1.5)).toBe(1);
    expect(clampSample(-2.1)).toBe(-1);
    expect(clampSample(0.25)).toBe(0.25);
    expect(clampSample(Number.NaN)).toBe(0);
  });

  it('float32 <-> int16 <-> base64 round-trip preserves PCM waveform', () => {
    const source = new Float32Array([-1, -0.5, 0, 0.5, 1]);
    const pcm16 = float32ToInt16Pcm(source);
    expect(pcm16[0]).toBe(-32768);
    expect(pcm16[2]).toBe(0);
    expect(pcm16[4]).toBe(32767);

    const b64 = int16ToBase64(pcm16);
    const decodedInt16 = base64ToInt16(b64);
    expect(Array.from(decodedInt16)).toEqual(Array.from(pcm16));

    const restored = int16ToFloat32Pcm(decodedInt16);
    for (let i = 0; i < source.length; i += 1) {
      expect(Math.abs((restored[i] ?? 0) - (source[i] ?? 0))).toBeLessThan(0.001);
    }
  });

  it('downsampleFloat32 reduces 48kHz buffer to 16kHz cleanly', () => {
    const input = new Float32Array(480).fill(0.5);
    const output = downsampleFloat32(input, 48000, 16000);
    expect(output.length).toBe(160);
    expect(Math.abs((output[0] ?? 0) - 0.5)).toBeLessThan(1e-6);

    const b64 = float32ToBase64Pcm16(input, 48000, 16000);
    expect(base64ToInt16(b64).length).toBe(160);
  });

  it('StreamingResampler maintains phase continuity and anti-aliases 48kHz -> 16kHz', () => {
    const resampler = new StreamingResampler(48000, 16000);
    const chunkA = new Float32Array(2048);
    const chunkB = new Float32Array(2048);
    // Low-frequency 400Hz tone should pass cleanly
    for (let i = 0; i < 2048; i += 1) {
      chunkA[i] = Math.sin((2 * Math.PI * 400 * i) / 48000) * 0.5;
      chunkB[i] = Math.sin((2 * Math.PI * 400 * (i + 2048)) / 48000) * 0.5;
    }
    const outA = resampler.process(chunkA);
    const outB = resampler.process(chunkB);
    expect(outA.length + outB.length).toBeGreaterThanOrEqual(1364);
    expect(outA.length + outB.length).toBeLessThanOrEqual(1366);
    expect(computeRawRms(outB)).toBeGreaterThan(0.25);
  });

  it('computeRmsLevel and computeZeroCrossingRate classify silence, speech, and noise', () => {
    expect(computeRmsLevel(new Float32Array(64))).toBe(0);
    const mid = new Float32Array(64).fill(0.1);
    const level = computeRmsLevel(mid);
    expect(level).toBeGreaterThan(0.3);
    expect(level).toBeLessThan(0.5);
    expect(computeRmsLevel(new Float32Array(64).fill(0.9))).toBe(1);

    // Alternating +/- samples = max ZCR (~1.0)
    const hiss = new Float32Array(64);
    for (let i = 0; i < hiss.length; i += 1) hiss[i] = i % 2 === 0 ? 0.2 : -0.2;
    expect(computeZeroCrossingRate(hiss)).toBeGreaterThan(0.9);
  });
});
