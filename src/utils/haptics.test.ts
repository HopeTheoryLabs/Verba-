import { describe, expect, it } from 'vitest';
import { HAPTIC_PATTERNS, triggerHapticCue, type HapticCue } from './haptics.ts';

describe('haptics', () => {
  it('invokes vibrate with semantic pattern when enabled', () => {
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
    expect(res.vibrated).toBe(true);
    expect(calls).toEqual([HAPTIC_PATTERNS.recordingStart]);
    expect(pulses).toEqual(['recordingStart']);
  });

  it('suppresses vibration and visual pulse when disabled', () => {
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
    expect(res.vibrated).toBe(false);
    expect(called).toBe(false);
    expect(pulsed).toBe(false);
  });

  it('still fires visual tactile pulse gracefully when navigator.vibrate is unavailable', () => {
    const pulses: HapticCue[] = [];
    const res = triggerHapticCue('turnCommitted', {
      enabled: true,
      vibrateImpl: null,
      onVisualPulse: (cue) => pulses.push(cue),
    });
    expect(res.vibrated).toBe(false);
    expect(pulses).toEqual(['turnCommitted']);
  });
});
