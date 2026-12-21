import test from 'node:test';
import assert from 'node:assert/strict';
import { HAPTIC_PATTERNS, triggerHapticCue, type HapticCue } from './haptics';

test('triggerHapticCue invokes vibrate with semantic pattern when enabled', () => {
  const calls: (number | number[])[] = [];
  const pulses: HapticCue[] = [];

  const res = triggerHapticCue('recordingStart', {
    enabled: true,
    vibrateImpl: (pattern) => {
      calls.push(pattern);
      return true;
    },
    onVisualPulse: (cue) => pulses.push(cue),
  });

  assert.equal(res.vibrated, true);
  assert.deepEqual(calls, [HAPTIC_PATTERNS.recordingStart]);
  assert.deepEqual(pulses, ['recordingStart']);
});

test('triggerHapticCue does nothing when disabled', () => {
  let called = false;
  let pulsed = false;

  const res = triggerHapticCue('playbackStart', {
    enabled: false,
    vibrateImpl: () => {
      called = true;
      return true;
    },
    onVisualPulse: () => {
      pulsed = true;
    },
  });

  assert.equal(res.vibrated, false);
  assert.equal(called, false);
  assert.equal(pulsed, false);
});

test('triggerHapticCue still fires visual tactile pulse gracefully when navigator.vibrate is unavailable', () => {
  const pulses: HapticCue[] = [];
  const res = triggerHapticCue('turnCommitted', {
    enabled: true,
    vibrateImpl: null,
    onVisualPulse: (cue) => pulses.push(cue),
  });

  assert.equal(res.vibrated, false);
  assert.deepEqual(pulses, ['turnCommitted']);
});
