import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  ESSENTIAL_TRAVEL_PHRASES,
  filterPhrases,
  finalizeLiveDraftTurns,
  mergeStreamingText,
  sanitizePhrasePayload,
  sanitizeSessionPayload,
  swapLanguagePair,
  upsertLiveDraftTurn,
  mergeTurns,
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

test('filterPhrases filters by category and search query', () => {
  const emergency = filterPhrases(ESSENTIAL_TRAVEL_PHRASES, 'emergency', '');
  assert.equal(emergency.length, 2);

  const allergy = filterPhrases(ESSENTIAL_TRAVEL_PHRASES, 'all', 'peanut');
  assert.equal(allergy.length, 1);
  assert.equal(allergy[0].id, 'seed_phrase_allergy');
});

test('sanitizePhrasePayload enforces blueprint bounds and rejects blank inputs', () => {
  const longSource = 'x'.repeat(700);
  const sanitized = sanitizePhrasePayload({
    ownerId: 'user_123!',
    sourceLang: 'en-US',
    targetLang: 'ja',
    sourceText: longSource,
    translatedText: 'テスト',
    category: 'dining',
    culturalNote: 'note',
  });
  assert.equal(sanitized.ownerId, 'user_123');
  assert.equal(sanitized.sourceText.length, BLUEPRINT_LIMITS.phraseSourceMax);
  assert.match(sanitized.sourceLang, BLUEPRINT_LIMITS.langPattern);

  assert.throws(() =>
    sanitizePhrasePayload({
      ownerId: 'u1',
      sourceLang: 'en',
      targetLang: 'ja',
      sourceText: '   ',
      translatedText: 'test',
      category: 'custom',
    }),
  );
});

test('sanitizeSessionPayload clamps turnCount and title length', () => {
  const session = sanitizeSessionPayload({
    ownerId: 'user_abc',
    sourceLang: 'en',
    targetLang: 'fr',
    title: 'A'.repeat(200),
    previewText: 'B'.repeat(400),
    turnCount: 999,
  });
  assert.equal(session.title.length, BLUEPRINT_LIMITS.sessionTitleMax);
  assert.equal(session.previewText.length, BLUEPRINT_LIMITS.sessionPreviewMax);
  assert.equal(session.turnCount, 500);
  assert.equal(session.status, 'active');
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
  const merged = mergeTurns([turn('old'), turn('both', 'saved')], [turn('both', 'screen'), turn('guest')]);
  assert.deepEqual(
    merged.map((item) => [item.id, item.translatedText]),
    [['old', 'old'], ['both', 'screen'], ['guest', 'guest']],
  );
});
