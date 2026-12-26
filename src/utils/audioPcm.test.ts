import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToInt16,
  clampSample,
  computeRmsLevel,
  downsampleFloat32,
  float32ToBase64Pcm16,
  float32ToInt16Pcm,
  int16ToBase64,
  int16ToFloat32Pcm,
  StreamingResampler,
} from './audioPcm';

test('clampSample bounds extremes and handles NaN safely', () => {
  assert.equal(clampSample(1.5), 1);
  assert.equal(clampSample(-2.1), -1);
  assert.equal(clampSample(0.25), 0.25);
  assert.equal(clampSample(Number.NaN), 0);
});

test('float32 <-> int16 <-> base64 round-trip preserves PCM waveform', () => {
  const source = new Float32Array([-1, -0.5, 0, 0.5, 1]);
  const pcm16 = float32ToInt16Pcm(source);
  assert.equal(pcm16[0], -32768);
  assert.equal(pcm16[2], 0);
  assert.equal(pcm16[4], 32767);

  const b64 = int16ToBase64(pcm16);
  const decodedInt16 = base64ToInt16(b64);
  assert.deepEqual(Array.from(decodedInt16), Array.from(pcm16));

  const restored = int16ToFloat32Pcm(decodedInt16);
  for (let i = 0; i < source.length; i += 1) {
    assert.ok(Math.abs(restored[i] - source[i]) < 0.001);
  }
});

test('downsampleFloat32 reduces 48kHz buffer to 16kHz cleanly', () => {
  const input = new Float32Array(480);
  input.fill(0.5);
  const output = downsampleFloat32(input, 48000, 16000);
  assert.equal(output.length, 160);
  assert.ok(Math.abs(output[0] - 0.5) < 1e-6);

  const b64 = float32ToBase64Pcm16(input, 48000, 16000);
  const pcm = base64ToInt16(b64);
  assert.equal(pcm.length, 160);
});

test('computeRmsLevel returns 0 for silence and scales speech into [0, 1]', () => {
  assert.equal(computeRmsLevel(new Float32Array(64)), 0);
  const mid = new Float32Array(64).fill(0.1);
  const level = computeRmsLevel(mid);
  assert.ok(level > 0.3 && level < 0.5);
  const loud = new Float32Array(64).fill(0.9);
  assert.equal(computeRmsLevel(loud), 1);
});

test('StreamingResampler preserves speech-band sine and strongly attenuates aliasing tones above Nyquist', () => {
  const inputRate = 48_000;
  const targetRate = 16_000;
  const totalSamples = 4800; // 100ms

  // 1 kHz speech-band tone should pass through near full amplitude
  const lowTone = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    lowTone[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / inputRate);
  }
  const lowResampler = new StreamingResampler(inputRate, targetRate);
  const lowOut = lowResampler.process(lowTone);
  assert.equal(lowOut.length, 1600);
  const lowTailRms = computeRmsLevel(lowOut.subarray(400));
  assert.ok(lowTailRms > 0.7, `expected 1kHz speech tone preserved (rms=${lowTailRms})`);

  // 14 kHz tone (above 8 kHz Nyquist of 16 kHz output) should be strongly attenuated
  const highTone = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    highTone[i] = 0.5 * Math.sin((2 * Math.PI * 14_000 * i) / inputRate);
  }
  const highResampler = new StreamingResampler(inputRate, targetRate);
  const highOut = highResampler.process(highTone);
  const highTailRms = computeRmsLevel(highOut.subarray(400));
  assert.ok(highTailRms < 0.3, `expected 14kHz aliasing tone attenuated (rms=${highTailRms})`);

  // Streaming across multiple smaller chunks yields the same total sample count
  const chunked = new StreamingResampler(inputRate, targetRate);
  let count = 0;
  for (let offset = 0; offset < totalSamples; offset += 480) {
    count += chunked.process(lowTone.subarray(offset, offset + 480)).length;
  }
  assert.equal(count, 1600);
});

