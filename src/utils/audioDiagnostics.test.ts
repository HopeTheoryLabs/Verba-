import assert from 'node:assert/strict';
import test from 'node:test';
import {
  amplitudeToDbFs,
  computePeakLevel,
  computePcmSpectrumBands,
  DB_FLOOR,
  dbFsToMeterRatio,
  evaluateBufferHealth,
  extractLogSpectrumFromBytes,
  extractWaveformSamples,
  formatDbFs,
  formatLatencyMs,
  formatSampleRate,
  stepPeakHold,
  WAVEFORM_SAMPLE_COUNT,
} from './audioDiagnostics.ts';

test('amplitudeToDbFs and dbFsToMeterRatio map signal amplitudes accurately', () => {
  assert.equal(amplitudeToDbFs(0), DB_FLOOR);
  assert.equal(amplitudeToDbFs(1), 0);
  assert.ok(Math.abs(amplitudeToDbFs(0.5) - -6.02) < 0.05);
  assert.ok(Math.abs(amplitudeToDbFs(0.1) - -20) < 0.05);

  assert.equal(dbFsToMeterRatio(-60), 0);
  assert.equal(dbFsToMeterRatio(0), 1);
  assert.ok(dbFsToMeterRatio(-6) > 0.8);
  assert.ok(dbFsToMeterRatio(-24) > 0.4 && dbFsToMeterRatio(-24) < 0.6);
});

test('computePeakLevel finds maximum absolute amplitude clamped to 1', () => {
  assert.equal(computePeakLevel(new Float32Array([])), 0);
  assert.ok(Math.abs(computePeakLevel(new Float32Array([0.1, -0.75, 0.3])) - 0.75) < 1e-6);
  assert.equal(computePeakLevel(new Float32Array([-1.8, 0.5])), 1);
});

test('stepPeakHold attacks immediately, holds for 900ms, then decays smoothly', () => {
  const attack = stepPeakHold({ currentDb: -6, prevHoldDb: -24, holdAgeMs: 500, dtMs: 16 });
  assert.equal(attack.holdDb, -6);
  assert.equal(attack.holdAgeMs, 0);

  const holding = stepPeakHold({ currentDb: -30, prevHoldDb: -6, holdAgeMs: 400, dtMs: 100 });
  assert.equal(holding.holdDb, -6);
  assert.equal(holding.holdAgeMs, 500);

  const decaying = stepPeakHold({ currentDb: -40, prevHoldDb: -6, holdAgeMs: 900, dtMs: 250 });
  assert.equal(decaying.holdDb, -12);
});

test('extractLogSpectrumFromBytes produces normalized bands peaking at dominant bin', () => {
  const fftBytes = new Uint8Array(128);
  // Put strong energy around bin 16 (~1 kHz at 16 kHz sample rate -> 62.5 Hz/bin)
  fftBytes[15] = 220;
  fftBytes[16] = 255;
  fftBytes[17] = 210;

  const bands = extractLogSpectrumFromBytes(fftBytes, 16_000, 32);
  assert.equal(bands.length, 32);
  const maxVal = Math.max(...bands);
  const maxIdx = bands.indexOf(maxVal);
  assert.ok(maxVal > 0.8, `Expected strong band peak, got ${maxVal}`);
  assert.ok(maxIdx >= 14 && maxIdx <= 21, `Expected 1 kHz peak in mid-bands, got index ${maxIdx}`);
});

test('computePcmSpectrumBands detects a pure 1 kHz sine tone in mid-spectrum bands', () => {
  const sampleRate = 16_000;
  const samples = new Float32Array(256);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sampleRate);
  }
  const bands = computePcmSpectrumBands(samples, sampleRate, 32);
  assert.equal(bands.length, 32);
  const maxVal = Math.max(...bands);
  const maxIdx = bands.indexOf(maxVal);
  assert.ok(maxVal > 0.5, `Expected tone energy > 0.5, got ${maxVal}`);
  assert.ok(maxIdx >= 14 && maxIdx <= 20, `Expected 1 kHz sine near band 17, got ${maxIdx}`);
});

test('evaluateBufferHealth classifies standby, nominal, advisory, and degraded states', () => {
  assert.deepEqual(
    evaluateBufferHealth({
      isLive: false,
      jitterMs: 0,
      droppedFrames: 0,
      queuedChunks: 0,
      reconnectAttempts: 0,
    }),
    { percent: 100, status: 'standby' },
  );

  const nominal = evaluateBufferHealth({
    isLive: true,
    jitterMs: 8,
    droppedFrames: 0,
    queuedChunks: 3,
    reconnectAttempts: 0,
  });
  assert.equal(nominal.status, 'nominal');
  assert.equal(nominal.percent, 100);

  const advisory = evaluateBufferHealth({
    isLive: true,
    jitterMs: 45,
    droppedFrames: 2,
    queuedChunks: 6,
    reconnectAttempts: 0,
  });
  assert.equal(advisory.status, 'advisory');
  assert.ok(advisory.percent >= 60 && advisory.percent < 85);

  const degraded = evaluateBufferHealth({
    isLive: true,
    jitterMs: 90,
    droppedFrames: 5,
    queuedChunks: 22,
    reconnectAttempts: 2,
  });
  assert.equal(degraded.status, 'degraded');
  assert.ok(degraded.percent < 60);
});

test('telemetry formatters produce clean broadcast notation', () => {
  assert.equal(formatSampleRate(48_000), '48.0 kHz');
  assert.equal(formatSampleRate(16_000), '16.0 kHz');
  assert.equal(formatSampleRate(0), '—');

  assert.equal(formatLatencyMs(14.4), '14 ms');
  assert.equal(formatLatencyMs(null), '—');

  assert.equal(formatDbFs(-60), '-∞ dB');
  assert.equal(formatDbFs(-12.34), '-12.3 dB');
  assert.equal(formatDbFs(0), '0.0 dB');
});

test('extractWaveformSamples triggers on rising zero-crossing and clamps amplitudes', () => {
  assert.equal(extractWaveformSamples(new Float32Array([]), 32).length, 32);
  assert.deepEqual(
    extractWaveformSamples(new Float32Array([]), 4),
    [0, 0, 0, 0],
  );

  // Build a sine wave shifted by -0.6pi so the first rising zero-crossing is inside the first half
  const pcm = new Float32Array(256);
  for (let i = 0; i < pcm.length; i += 1) {
    pcm[i] = 1.4 * Math.sin((2 * Math.PI * 3 * i) / pcm.length - 0.6 * Math.PI);
  }
  const wave = extractWaveformSamples(pcm, WAVEFORM_SAMPLE_COUNT);
  assert.equal(wave.length, WAVEFORM_SAMPLE_COUNT);
  assert.ok(wave[0] > 0, `Expected rising zero-crossing trigger start > 0, got ${wave[0]}`);
  assert.ok(Math.max(...wave) <= 1 && Math.min(...wave) >= -1);
});
