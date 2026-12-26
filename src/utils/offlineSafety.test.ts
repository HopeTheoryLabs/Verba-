import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePackSizeKb, getOfflinePackByLang, OFFLINE_LANGUAGE_PACKS, translateOffline } from './offlinePacks';
import { createOfflineTurn, isApproximateTurn } from './turns';

const lookup = (text: string, sourceLang = 'en', targetLang = 'ja') =>
  translateOffline({
    text,
    sourceLang,
    targetLang,
    downloadedCodes: OFFLINE_LANGUAGE_PACKS.map((pack) => pack.langCode),
  });

test('never swaps one fact for another', () => {
  const unsafe = [
    'I have a severe shellfish allergy', // used to say "peanut and nut allergy"
    'I am allergic to penicillin',
    'My friend has a peanut allergy',
    'I lost my child', // used to say "I lost my passport and wallet"
    'I lost my phone',
    'I need help',
    'I need',
    'A table for four, please',
    'table for 4',
    'I need a doctor for my dog',
  ];
  for (const text of unsafe) assert.equal(lookup(text), null, text);
});

test('still finds saved phrases from natural variations', () => {
  const cases: Array<[string, RegExp]> = [
    ['I need a doctor and an ambulance', /doctor/],
    ['call an ambulance please', /ambulance/],
    ['peanut allergy', /peanut/],
    ['Where is the police station', /police station/],
    ['I lost my passport', /passport/],
    ['train tickets', /ticket/],
  ];
  for (const [text, expected] of cases) {
    const match = lookup(text);
    assert.ok(match, text);
    assert.match(match.matchedSource, expected, text);
    assert.equal(match.isExact, false, text);
  }
});

test('every saved phrase matches itself exactly, in both directions', () => {
  for (const pack of OFFLINE_LANGUAGE_PACKS) {
    for (const entry of pack.entries) {
      const forward = lookup(entry.english, 'en', pack.langCode);
      assert.equal(forward?.isExact, true, entry.id);
      assert.equal(forward?.translatedText, entry.translated, entry.id);
      const reverse = lookup(entry.translated, pack.langCode, 'en');
      assert.equal(reverse?.isExact, true, entry.id);
      assert.equal(reverse?.translatedText, entry.english, entry.id);
    }
  }
});

test('an approximate match is shown as the saved phrase, not as the user’s words', () => {
  const direction = { speaker: 'a', sourceLang: 'en', targetLang: 'ja' } as const;
  const spoken = 'peanut allergy';
  const match = lookup(spoken)!;
  const turn = createOfflineTurn(spoken, match, direction);
  assert.equal(turn.sourceText, match.matchedSource);
  assert.match(turn.culturalNote ?? '', /Closest saved phrase to “peanut allergy”/);

  assert.equal(isApproximateTurn(turn), true);

  const full = match.matchedSource;
  const exact = createOfflineTurn(full, lookup(full)!, direction);
  assert.equal(exact.sourceText, full);
  assert.equal(isApproximateTurn(exact), false);
});

test('pack sizes shown to users are the real sizes', () => {
  const pack = getOfflinePackByLang('ja')!;
  const bytes = new TextEncoder().encode(JSON.stringify(pack)).length;
  assert.equal(calculatePackSizeKb(pack), Math.round(bytes / 1024));
});
