import { describe, expect, it } from 'vitest';
import {
  createSilencePcm16Base64,
  getDelayPresetMeta,
  sanitizeDelayPreset,
  SpeechTurnGate,
} from './speechTurnGate.ts';

describe('SpeechTurnGate', () => {
  it('getDelayPresetMeta and sanitizeDelayPreset default safely to natural 1.2s pause', () => {
    expect(sanitizeDelayPreset('unknown')).toBe('natural');
    expect(sanitizeDelayPreset(null)).toBe('natural');
    expect(getDelayPresetMeta('natural').pauseMs).toBe(1200);
    expect(getDelayPresetMeta('thoughtful').pauseMs).toBe(2200);
    expect(getDelayPresetMeta('manual').pauseMs).toBe(0);
    expect(getDelayPresetMeta('instant').pauseMs).toBe(300);
  });

  it('buffers utterance during speech, cancels pause if speaker resumes, and commits after full pause', () => {
    const gate = new SpeechTurnGate({
      preset: 'natural',
      speechThreshold: 0.03,
      adaptiveNoiseFloor: false,
      preRollFrames: 2,
      minSpeechMs: 200,
    });

    let res = gate.pushFrame('pre1', 0.005, 100);
    expect(res.chunksToSend).toHaveLength(0);
    expect(res.snapshot.phase).toBe('listening');

    gate.pushFrame('pre2', 0.006, 100);

    res = gate.pushFrame('speech1', 0.12, 100);
    expect(res.commitTurn).toBe(false);
    expect(res.snapshot.phase).toBe('recording');
    expect(res.snapshot.bufferedChunks).toBe(3);

    gate.pushFrame('speech2', 0.14, 100);
    res = gate.pushFrame('speech3', 0.11, 100);
    expect(res.snapshot.canCommitNow).toBe(true);

    for (let i = 0; i < 6; i += 1) {
      res = gate.pushFrame(`sil_${i}`, 0.004, 100);
    }
    expect(res.snapshot.phase).toBe('waiting_pause');
    expect(res.snapshot.pauseRemainingMs).toBe(600);
    expect(res.snapshot.pauseProgress).toBeCloseTo(0.5, 2);

    res = gate.pushFrame('speech4', 0.1, 100);
    expect(res.snapshot.phase).toBe('recording');
    expect(res.snapshot.pauseProgress).toBe(0);

    for (let i = 0; i < 11; i += 1) {
      res = gate.pushFrame(`end_${i}`, 0.003, 100);
      expect(res.commitTurn).toBe(false);
    }
    res = gate.pushFrame('end_11', 0.003, 100);
    expect(res.commitTurn).toBe(true);
    expect(res.chunksToSend[0]).toBe('pre1');
    expect(res.snapshot.phase).toBe('translating');

    gate.markTurnDelivered();
    expect(gate.getSnapshot().phase).toBe('listening');
  });

  it('adapts to elevated ambient cafe/airport noise floor without false triggering', () => {
    const gate = new SpeechTurnGate({
      preset: 'natural',
      speechThreshold: 0.035,
      adaptiveNoiseFloor: true,
      snrOnsetRatio: 2.2,
      minSpeechMs: 200,
    });

    // Feed 25 frames of steady 0.03 ambient noise -> noise floor adapts up
    for (let i = 0; i < 25; i += 1) {
      const res = gate.pushFrame(`amb_${i}`, 0.03, 100);
      expect(res.snapshot.phase).toBe('listening');
      expect(res.commitTurn).toBe(false);
    }
    expect(gate.getSnapshot().noiseFloor).toBeGreaterThan(0.02);

    // Slight bump to 0.045 still stays below adaptive onset threshold (~0.07)
    const mildBump = gate.pushFrame('bump', 0.045, 100);
    expect(mildBump.snapshot.phase).toBe('listening');

    // Clear human voice well above ambient floor triggers recording cleanly
    const voice = gate.pushFrame('voice', 0.18, 100);
    expect(voice.snapshot.phase).toBe('recording');
  });

  it('enforces post-playback echo hangover cooldown after translated voice stops', () => {
    const gate = new SpeechTurnGate({
      preset: 'natural',
      speechThreshold: 0.03,
      adaptiveNoiseFloor: false,
      echoHangoverMs: 300,
    });

    // While audio plays
    let res = gate.pushFrame('echo0', 0.3, 100, true);
    expect(res.snapshot.bufferedChunks).toBe(0);

    // 100ms and 200ms after playback stops -> room reverb still suppressed
    res = gate.pushFrame('reverb1', 0.25, 100, false);
    expect(res.snapshot.bufferedChunks).toBe(0);
    res = gate.pushFrame('reverb2', 0.22, 100, false);
    expect(res.snapshot.bufferedChunks).toBe(0);

    // After 300ms cooldown expires -> real user speech captures normally
    res = gate.pushFrame('reverb3', 0.01, 100, false);
    expect(res.snapshot.bufferedChunks).toBe(0);
    res = gate.pushFrame('real_speech', 0.2, 100, false);
    expect(res.snapshot.phase).toBe('recording');
  });

  it('supports external neural VAD speech probability input', () => {
    const gate = new SpeechTurnGate({ preset: 'natural', speechThreshold: 0.03 });
    const noiseWithLowProb = gate.pushFrame('n1', 0.2, 100, false, 0.1);
    expect(noiseWithLowProb.snapshot.phase).toBe('listening');

    const speechWithHighProb = gate.pushFrame('s1', 0.08, 100, false, 0.85);
    expect(speechWithHighProb.snapshot.phase).toBe('recording');
  });

  it('discards brief transient clicks and supports manual flush & instant mode', () => {
    const gate = new SpeechTurnGate({
      preset: 'natural',
      speechThreshold: 0.03,
      adaptiveNoiseFloor: false,
      minSpeechMs: 250,
    });
    gate.pushFrame('click', 0.2, 100);
    const res = gate.pushFrame('s1', 0.002, 500);
    expect(res.commitTurn).toBe(false);
    expect(res.snapshot.phase).toBe('listening');

    const manual = new SpeechTurnGate({
      preset: 'manual',
      speechThreshold: 0.03,
      adaptiveNoiseFloor: false,
      minSpeechMs: 200,
    });
    manual.pushFrame('m1', 0.15, 150);
    manual.pushFrame('m2', 0.15, 150);
    const flushed = manual.flushNow();
    expect(flushed.commitTurn).toBe(true);
    expect(flushed.chunksToSend).toEqual(['m1', 'm2']);

    const instant = new SpeechTurnGate({ preset: 'instant' });
    const live = instant.pushFrame('live1', 0.15, 128, false);
    expect(live.chunksToSend).toEqual(['live1']);
    expect(live.commitTurn).toBe(false);
  });

  it('createSilencePcm16Base64 generates valid zeroed PCM16 base64', () => {
    const b64 = createSilencePcm16Base64(250);
    const raw = Buffer.from(b64, 'base64');
    expect(raw.length).toBe(16000 * 0.25 * 2);
    expect(raw[0]).toBe(0);
    expect(raw[raw.length - 1]).toBe(0);
  });
});
