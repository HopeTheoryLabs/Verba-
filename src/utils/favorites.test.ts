import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFavoriteKey,
  isTurnFavorited,
  removeFavoriteById,
  sanitizeStoredFavorites,
  toggleFavoritePhrase,
} from './favorites.ts';

test('toggleFavoritePhrase adds, deduplicates, and removes cleanly', () => {
  const sample = {
    sourceLang: 'en',
    targetLang: 'bn',
    sourceText: 'Excuse me, where is the pharmacy?',
    translatedText: 'মাফ করবেন, ফার্মেসিটা কোথায়?',
    pronunciation: 'Maf korben, farmesita kothay?',
    tone: 'polite' as const,
  };

  const first = toggleFavoritePhrase([], sample);
  assert.equal(first.added, true);
  assert.equal(first.next.length, 1);
  assert.equal(first.next[0].pronunciation, 'Maf korben, farmesita kothay?');
  assert.equal(isTurnFavorited(first.next, sample), true);

  // Case/whitespace variations normalize to the same key and toggle off
  const second = toggleFavoritePhrase(first.next, {
    ...sample,
    sourceText: '  EXCUSE ME,   where is the pharmacy? ',
  });
  assert.equal(second.added, false);
  assert.equal(second.next.length, 0);
  assert.equal(isTurnFavorited(second.next, sample), false);
});

test('toggleFavoritePhrase ignores empty translations and removeFavoriteById removes target only', () => {
  const ignored = toggleFavoritePhrase([], {
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Hello',
    translatedText: '   ',
  });
  assert.equal(ignored.added, false);
  assert.equal(ignored.next.length, 0);

  const a = toggleFavoritePhrase([], {
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Hello',
    translatedText: 'こんにちは',
  }).next;
  const ab = toggleFavoritePhrase(a, {
    sourceLang: 'en',
    targetLang: 'es',
    sourceText: 'Thanks',
    translatedText: 'Gracias',
  }).next;
  assert.equal(ab.length, 2);
  const remaining = removeFavoriteById(ab, ab[0].id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].translatedText, 'こんにちは');
});

test('sanitizeStoredFavorites filters malformed records and removes duplicates', () => {
  const dupKey = createFavoriteKey('en', 'bn', 'Hello', 'হ্যালো');
  const cleaned = sanitizeStoredFavorites([
    null,
    { sourceLang: 'xx', targetLang: 'en', sourceText: 'bad', translatedText: 'bad' },
    { sourceLang: 'en', targetLang: 'bn', sourceText: 'Hello', translatedText: 'হ্যালো' },
    { sourceLang: 'en', targetLang: 'bn', sourceText: 'hello ', translatedText: 'হ্যালো' },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].key, dupKey);
});
