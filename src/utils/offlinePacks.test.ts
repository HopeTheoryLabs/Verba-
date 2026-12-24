import test from 'node:test';
import assert from 'node:assert/strict';
import { getLanguageByCode, isSupportedLanguageCode } from './languages';
import {
  calculatePackSizeKb,
  generateWaveBarHeights,
  getDownloadedPackEntries,
  getOfflinePackByLang,
  getQuickPhrasesForPair,
  OFFLINE_LANGUAGE_PACKS,
  translateOffline,
} from './offlinePacks';

test('all offline packs include medical, emergency, and transit phrases with positive KB size', () => {
  assert.ok(OFFLINE_LANGUAGE_PACKS.length >= 6);
  for (const pack of OFFLINE_LANGUAGE_PACKS) {
    const categories = new Set(pack.entries.map((e) => e.category));
    assert.ok(categories.has('medical'), `${pack.langCode} missing medical`);
    assert.ok(categories.has('emergency'), `${pack.langCode} missing emergency`);
    assert.ok(categories.has('transit'), `${pack.langCode} missing transit`);
    assert.ok(calculatePackSizeKb(pack) >= 4);
  }
});

test('translateOffline translates English medical and allergy phrases when pack is downloaded', () => {
  const result = translateOffline({
    text: 'I need a doctor and an ambulance',
    sourceLang: 'en',
    targetLang: 'ja',
    downloadedCodes: ['ja'],
  });
  assert.ok(result);
  assert.equal(result.category, 'medical');
  assert.match(result.translatedText, /救急車/);

  const notDownloaded = translateOffline({
    text: 'I need a doctor',
    sourceLang: 'en',
    targetLang: 'es',
    downloadedCodes: ['ja'],
  });
  assert.equal(notDownloaded, null);
});

test('translateOffline supports reverse lookup and two-pack pivoting', () => {
  const reverse = translateOffline({
    text: 'Necesito un médico',
    sourceLang: 'es',
    targetLang: 'en',
    downloadedCodes: ['es'],
  });
  assert.ok(reverse);
  assert.match(reverse.translatedText, /doctor/i);

  const pivot = translateOffline({
    text: 'Necesito un médico',
    sourceLang: 'es',
    targetLang: 'ja',
    downloadedCodes: ['es', 'ja'],
  });
  assert.ok(pivot);
  assert.match(pivot.translatedText, /医者/);
  assert.deepEqual(pivot.usedPackCodes, ['es', 'ja']);
});

test('getDownloadedPackEntries filters by category and search query', () => {
  const medicalOnly = getDownloadedPackEntries(['ja', 'es'], 'medical', '');
  assert.ok(medicalOnly.length >= 6);
  assert.ok(medicalOnly.every((item) => item.category === 'medical'));

  const passportOnly = getDownloadedPackEntries(['ja', 'es'], 'all', 'passport');
  assert.equal(passportOnly.length, 2);
});

test('generateWaveBarHeights returns bounded symmetrical envelope values', () => {
  const silent = generateWaveBarHeights(0, 12, 0);
  assert.equal(silent.length, 12);
  assert.ok(silent.every((h) => h >= 0.18 && h <= 0.25));

  const active = generateWaveBarHeights(0.9, 12, 1.2);
  assert.equal(active.length, 12);
  assert.ok(active.every((h) => h >= 0.18 && h <= 1));
  assert.ok(Math.max(...active) > 0.65);

  assert.ok(getOfflinePackByLang('ja-JP'));
});

test('Bengali is supported across language lookup, offline medical translation, and pivoting', () => {
  assert.equal(isSupportedLanguageCode('bn'), true);
  assert.equal(isSupportedLanguageCode('bn-BD'), true);
  const bn = getLanguageByCode('bn');
  assert.equal(bn.name, 'Bengali');
  assert.equal(bn.nativeName, 'বাংলা');
  assert.equal(bn.bcp47, 'bn-BD');

  const enToBn = translateOffline({
    text: 'I need a doctor',
    sourceLang: 'en',
    targetLang: 'bn',
    downloadedCodes: ['bn'],
  });
  assert.ok(enToBn);
  assert.equal(enToBn.category, 'medical');
  assert.match(enToBn.translatedText, /ডাক্তার/);

  const bnToEn = translateOffline({
    text: 'আমার একজন ডাক্তার দরকার।',
    sourceLang: 'bn',
    targetLang: 'en',
    downloadedCodes: ['bn'],
  });
  assert.ok(bnToEn);
  assert.match(bnToEn.translatedText, /doctor/i);

  const bnToJa = translateOffline({
    text: 'আমার একজন ডাক্তার দরকার।',
    sourceLang: 'bn',
    targetLang: 'ja',
    downloadedCodes: ['bn', 'ja'],
  });
  assert.ok(bnToJa);
  assert.match(bnToJa.translatedText, /医者/);
  assert.deepEqual(bnToJa.usedPackCodes, ['bn', 'ja']);
});

test('translateOffline rejects negated medical/allergy queries to prevent dangerous opposite-meaning matches', () => {
  const negatedAllergy = translateOffline({
    text: 'I do not have a peanut allergy',
    sourceLang: 'en',
    targetLang: 'ja',
    downloadedCodes: ['ja'],
  });
  assert.equal(negatedAllergy, null);

  const negatedAmbulance = translateOffline({
    text: 'Do not call an ambulance',
    sourceLang: 'en',
    targetLang: 'bn',
    downloadedCodes: ['bn'],
  });
  assert.equal(negatedAmbulance, null);

  const negatedBengali = translateOffline({
    text: 'আমার ডাক্তার দরকার না',
    sourceLang: 'bn',
    targetLang: 'en',
    downloadedCodes: ['bn'],
  });
  assert.equal(negatedBengali, null);

  const unrelatedSentence = translateOffline({
    text: 'I enjoyed reading a novel about trains in the quiet park yesterday',
    sourceLang: 'en',
    targetLang: 'ja',
    downloadedCodes: ['ja'],
  });
  assert.equal(unrelatedSentence, null);
});

test('getQuickPhrasesForPair syncs phrases dynamically to Bengali <-> English and Bengali <-> Japanese', () => {
  const bnEn = getQuickPhrasesForPair('bn', 'en', 5);
  assert.equal(bnEn.length, 5);
  assert.equal(bnEn[0].sourceLang, 'bn');
  assert.equal(bnEn[0].targetLang, 'en');
  assert.match(bnEn[0].sourceText, /[\u0980-\u09FF]/);

  const bnJa = getQuickPhrasesForPair('bn', 'ja', 5);
  assert.ok(bnJa.length >= 3);
  assert.equal(bnJa[0].sourceLang, 'bn');
  assert.equal(bnJa[0].targetLang, 'ja');
  assert.match(bnJa[0].sourceText, /[\u0980-\u09FF]/);
  assert.match(bnJa[0].translatedText, /[\u3040-\u30FF\u4E00-\u9FFF]/);
});
