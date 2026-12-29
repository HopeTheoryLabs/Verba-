import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompactSvgWavePath,
  synthesizeListeningWaveform,
} from './waveformRenderer.ts';

test('synthesizeListeningWaveform outputs flat zero trace when idle and bounded animated waves when active', () => {
  const idle = synthesizeListeningWaveform('idle', 0.5, 1.2, 32);
  assert.equal(idle.length, 32);
  assert.ok(idle.every((v) => v === 0));

  const listening = synthesizeListeningWaveform('listening', 0.1, 0.8, 64);
  const recording = synthesizeListeningWaveform('recording', 0.7, 0.8, 64);
  assert.equal(listening.length, 64);
  assert.equal(recording.length, 64);

  const listenPeak = Math.max(...listening.map((v) => Math.abs(v)));
  const recPeak = Math.max(...recording.map((v) => Math.abs(v)));
  assert.ok(listenPeak > 0.05 && listenPeak <= 1);
  assert.ok(recPeak > listenPeak && recPeak <= 1);
});

test('buildCompactSvgWavePath generates valid smooth quadratic SVG path data', () => {
  assert.equal(buildCompactSvgWavePath([], 48, 16), '');
  const path = buildCompactSvgWavePath([0, 0.5, -0.5, 0.25, 0], 48, 16);
  assert.ok(path.startsWith('M 0.0 8.0'));
  assert.ok(path.includes(' Q '));
  assert.ok(path.includes(' L 48.0 8.0'));
});
