import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSilencePcm16Base64,
  getDelayPresetMeta,
  sanitizeDelayPreset,
  SpeechTurnGate,
} from './speechTurnGate';

test('getDelayPresetMeta and sanitizeDelayPreset default safely to natural 1.2s pause', () => {
  assert.equal(sanitizeDelayPreset('unknown'), 'natural');
  assert.equal(sanitizeDelayPreset(null), 'natural');
  assert.equal(getDelayPresetMeta('natural').pauseMs, 1200);
  assert.equal(getDelayPresetMeta('thoughtful').pauseMs, 2200);
  assert.equal(getDelayPresetMeta('manual').pauseMs, 0);
  assert.equal(getDelayPresetMeta('instant').pauseMs, 300);
});

test('SpeechTurnGate buffers utterance during speech and waits for full pause delay before committing', () => {
  const gate = new SpeechTurnGate({
    preset: 'natural',
    speechThreshold: 0.02,
    preRollFrames: 2,
    minSpeechMs: 200,
  });

  // Two quiet pre-roll frames before speaking
  let res = gate.pushFrame('pre1', 0.005, 100);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.snapshot.phase, 'listening');

  res = gate.pushFrame('pre2', 0.006, 100);
  assert.equal(res.chunksToSend.length, 0);

  // Active speech (300ms) -> buffered locally, NOT sent yet!
  res = gate.pushFrame('speech1', 0.08, 100);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.commitTurn, false);
  assert.equal(res.snapshot.phase, 'recording');
  assert.equal(res.snapshot.bufferedChunks, 3); // pre1 + pre2 + speech1

  res = gate.pushFrame('speech2', 0.09, 100);
  res = gate.pushFrame('speech3', 0.07, 100);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.snapshot.canCommitNow, true);

  // Pause begins (600ms of silence -> still waiting, countdown at 50%)
  for (let i = 0; i < 6; i++) {
    res = gate.pushFrame(`sil_${i}`, 0.004, 100);
  }
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.commitTurn, false);
  assert.equal(res.snapshot.phase, 'waiting_pause');
  assert.equal(res.snapshot.pauseRemainingMs, 600);
  assert.ok(Math.abs(res.snapshot.pauseProgress - 0.5) < 0.01);

  // Speaker resumes talking mid-pause -> countdown cancels cleanly!
  res = gate.pushFrame('speech4', 0.06, 100);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.snapshot.phase, 'recording');
  assert.equal(res.snapshot.pauseProgress, 0);

  // Full 1200ms silence after speaker finishes -> flushes complete utterance & commits turn!
  for (let i = 0; i < 11; i++) {
    res = gate.pushFrame(`end_${i}`, 0.003, 100);
    assert.equal(res.commitTurn, false);
  }
  res = gate.pushFrame('end_11', 0.003, 100);
  assert.equal(res.commitTurn, true);
  assert.equal(res.chunksToSend[0], 'pre1'); // Opening syllable preserved!
  assert.equal(res.chunksToSend.length, 24);
  assert.equal(res.snapshot.phase, 'translating');

  gate.markTurnDelivered();
  assert.equal(gate.getSnapshot().phase, 'listening');
});

test('SpeechTurnGate discards brief transient noise bursts without translating', () => {
  const gate = new SpeechTurnGate({ preset: 'natural', speechThreshold: 0.02, minSpeechMs: 250 });

  // Single 100ms click/cough
  gate.pushFrame('click', 0.1, 100);
  assert.equal(gate.getSnapshot().phase, 'recording');

  // Followed by 500ms silence -> discarded cleanly
  let res = gate.pushFrame('s1', 0.002, 500);
  assert.equal(res.commitTurn, false);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.snapshot.phase, 'listening');
  assert.equal(res.snapshot.bufferedChunks, 0);
});

test('SpeechTurnGate manual mode holds speech indefinitely until flushNow()', () => {
  const gate = new SpeechTurnGate({ preset: 'manual', speechThreshold: 0.02, minSpeechMs: 200 });
  gate.pushFrame('m1', 0.08, 150);
  gate.pushFrame('m2', 0.08, 150);
  const afterLongPause = gate.pushFrame('s1', 0.001, 5000);
  assert.equal(afterLongPause.commitTurn, false);
  assert.equal(afterLongPause.chunksToSend.length, 0);
  assert.equal(afterLongPause.snapshot.canCommitNow, true);

  const flushed = gate.flushNow();
  assert.equal(flushed.commitTurn, true);
  assert.deepEqual(flushed.chunksToSend, ['m1', 'm2', 's1']);
  assert.equal(flushed.snapshot.phase, 'translating');
});

test('SpeechTurnGate echo guard ignores microphone frames while translated voice is playing', () => {
  const gate = new SpeechTurnGate({ preset: 'natural', speechThreshold: 0.02 });
  const res = gate.pushFrame('echo1', 0.25, 128, true);
  assert.equal(res.chunksToSend.length, 0);
  assert.equal(res.commitTurn, false);
  assert.equal(res.snapshot.bufferedChunks, 0);
});

test('SpeechTurnGate instant mode streams PCM frames immediately', () => {
  const gate = new SpeechTurnGate({ preset: 'instant' });
  const res = gate.pushFrame('live1', 0.06, 128, false);
  assert.deepEqual(res.chunksToSend, ['live1']);
  assert.equal(res.commitTurn, false);
  assert.equal(res.snapshot.phase, 'recording');
});

test('createSilencePcm16Base64 generates valid non-empty zeroed PCM16 base64', () => {
  const b64 = createSilencePcm16Base64(250);
  assert.ok(b64.length > 100);
  const raw = Buffer.from(b64, 'base64');
  assert.equal(raw.length, 16000 * 0.25 * 2);
  assert.equal(raw[0], 0);
  assert.equal(raw[raw.length - 1], 0);
});

test('SpeechTurnGate adapts noise floor in noisy rooms and commits cleanly when speaker pauses', () => {
  const gate = new SpeechTurnGate({
    preset: 'natural',
    speechThreshold: 0.022,
    minSpeechMs: 200,
  });

  // Calibrate to steady moderate-noisy cafe murmur (rms 0.020 -> rises cleanly)
  for (let i = 0; i < 20; i++) {
    gate.pushFrame(`amb_${i}`, 0.019, 100);
  }
  assert.equal(gate.getSnapshot().phase, 'listening');
  assert.equal(gate.getSnapshot().ambientQuality, 'moderate');

  // Now push ambient noise slightly higher (rms 0.036) which stays below adapted onset threshold
  for (let i = 0; i < 20; i++) {
    gate.pushFrame(`cafe_${i}`, 0.036, 100);
  }
  const adapted = gate.getSnapshot();
  assert.equal(adapted.phase, 'listening');
  assert.equal(adapted.ambientQuality, 'noisy');

  // Active human speech clearly above noisy floor (rms 0.14 for 300ms)
  gate.pushFrame('voice1', 0.14, 100);
  gate.pushFrame('voice2', 0.15, 100);
  const speaking = gate.pushFrame('voice3', 0.13, 100);
  assert.equal(speaking.snapshot.phase, 'recording');

  // Speaker stops while noisy cafe murmur continues at 0.036 -> gate detects pause and commits!
  let committed = false;
  for (let i = 0; i < 12; i++) {
    const res = gate.pushFrame(`pause_cafe_${i}`, 0.036, 100);
    if (res.commitTurn) {
      committed = true;
      break;
    }
  }
  assert.equal(committed, true);
});
