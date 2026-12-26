import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLUEPRINT_LIMITS,
  finalizeLiveDraftTurns,
  mergeStreamingText,
  mergeTurns,
  sanitizeId,
  sanitizeLangCode,
  swapLanguagePair,
  truncateText,
  upsertLiveDraftTurn,
  type ConversationTurn,
} from './interpreterState';

test('swapLanguagePair swaps source and target cleanly', () => {
  assert.deepEqual(swapLanguagePair('en', 'ja'), ['ja', 'en']);
});

test('mergeStreamingText joins streaming chunks cleanly without awkward spacing', () => {
  assert.equal(mergeStreamingText('', 'Hello'), 'Hello');
  assert.equal(mergeStreamingText('Hello', 'world'), 'Hello world');
  assert.equal(mergeStreamingText('Hello world', '!'), 'Hello world!');
  assert.equal(mergeStreamingText('こんにちは', '世界'), 'こんにちは世界');
  assert.equal(mergeStreamingText('Hello', 'Hello traveler'), 'Hello traveler');
});

test('upsertLiveDraftTurn appends and merges draft turns then finalizes', () => {
  let turns = upsertLiveDraftTurn([], {
    speaker: 'a',
    sourceLang: 'en',
    targetLang: 'es',
    inputDelta: 'Where is',
    timestamp: '10:15',
  });
  turns = upsertLiveDraftTurn(turns, {
    speaker: 'a',
    sourceLang: 'en',
    targetLang: 'es',
    inputDelta: 'the gate?',
    outputDelta: '¿Dónde está la puerta?',
    timestamp: '10:15',
  });
  assert.equal(turns.length, 1);
  assert.equal(turns[0].sourceText, 'Where is the gate?');
  assert.equal(turns[0].translatedText, '¿Dónde está la puerta?');
  assert.equal(turns[0].isLiveDraft, true);

  const finalized = finalizeLiveDraftTurns(turns);
  assert.equal(finalized[0].isLiveDraft, false);
});

test('sanitizeId, sanitizeLangCode, and truncateText enforce Firestore rule bounds', () => {
  assert.equal(sanitizeId('user_123!'), 'user_123');
  assert.match(sanitizeId('   '), BLUEPRINT_LIMITS.idPattern);
  assert.equal(sanitizeLangCode('en-US'), 'en-US');
  assert.equal(sanitizeLangCode('invalid;drop', 'bn'), 'in');
  assert.equal(sanitizeLangCode('1234', 'bn'), 'bn');
  assert.equal(truncateText('  hello world  ', 5), 'hello');
});

test('mergeTurns keeps guest turns, adds saved history before them and never duplicates', () => {
  const turn = (id: string, translatedText = id): ConversationTurn => ({
    id,
    speaker: 'a',
    sourceLang: 'en',
    targetLang: 'bn',
    sourceText: id,
    translatedText,
    timestamp: '10:00',
  });
  const merged = mergeTurns(
    [turn('old'), turn('both', 'saved')],
    [turn('both', 'screen'), turn('guest')],
  );
  assert.deepEqual(
    merged.map((item) => [item.id, item.translatedText]),
    [
      ['old', 'old'],
      ['both', 'screen'],
      ['guest', 'guest'],
    ],
  );
});
