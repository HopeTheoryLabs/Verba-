import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBrandVoiceInstruction,
  detectSpeakerSideFromTranscript,
  sanitizeBrandContext,
  translateOfflineAutoDetect,
} from './bilingualAutoDetect';

test('detectSpeakerSideFromTranscript distinguishes Japanese and English accurately', () => {
  assert.equal(
    detectSpeakerSideFromTranscript('Excuse me, does this train stop at Kyoto?', 'en', 'ja'),
    'a',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('すみません、次の電車は何番線ですか？', 'en', 'ja'),
    'b',
  );
  // Swapped order: Japanese is A, English is B
  assert.equal(
    detectSpeakerSideFromTranscript('はい、京都駅に停まります。', 'ja', 'en'),
    'a',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('Thank you very much for your help.', 'ja', 'en'),
    'b',
  );
});

test('detectSpeakerSideFromTranscript distinguishes Bengali, Arabic, Korean, and Chinese scripts', () => {
  assert.equal(
    detectSpeakerSideFromTranscript('আমার একজন ডাক্তার দরকার।', 'en', 'bn'),
    'b',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('أحتاج إلى طبيب من فضلك', 'en', 'ar'),
    'b',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('의사가 필요합니다', 'en', 'ko'),
    'b',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('请问去机场的下一班快车在几号站台？', 'en', 'zh'),
    'b',
  );
});

test('detectSpeakerSideFromTranscript distinguishes Latin-script language pairs', () => {
  assert.equal(
    detectSpeakerSideFromTranscript('Necesito un médico, por favor llame a una ambulancia', 'en', 'es'),
    'b',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('Could we please review our meeting agenda?', 'en', 'es'),
    'a',
  );
  assert.equal(
    detectSpeakerSideFromTranscript("Bonjour, j'ai une réservation pour deux personnes", 'en', 'fr'),
    'b',
  );
  assert.equal(
    detectSpeakerSideFromTranscript('Bitte rufen Sie einen Krankenwagen', 'en', 'de'),
    'b',
  );
});

test('sanitizeBrandContext enforces limits and deduplicates terms cleanly', () => {
  const sanitized = sanitizeBrandContext({
    companyName: '  Hope Theory Labs \n Inc  ',
    voiceTone: 'Calm, executive, and accurate.',
    keyTerms: ['Verba', 'verba', 'Company Brain', '', 'Hope Theory Labs'],
  });
  assert.ok(sanitized);
  assert.equal(sanitized.companyName, 'Hope Theory Labs Inc');
  assert.deepEqual(sanitized.keyTerms, ['Verba', 'Company Brain', 'Hope Theory Labs']);

  const prompt = buildBrandVoiceInstruction(sanitized);
  assert.match(prompt, /Hope Theory Labs Inc/);
  assert.match(prompt, /Calm, executive, and accurate/);
  assert.match(prompt, /Company Brain/);

  assert.equal(sanitizeBrandContext({}), null);
  assert.equal(buildBrandVoiceInstruction(null), '');
});

test('translateOfflineAutoDetect translates both English and local language hands-free', () => {
  const enToJa = translateOfflineAutoDetect({
    text: 'I need a doctor please call an ambulance',
    langA: 'en',
    langB: 'ja',
    downloadedCodes: ['ja'],
  });
  assert.ok(enToJa);
  assert.equal(enToJa.speaker, 'a');
  assert.equal(enToJa.sourceLang, 'en');
  assert.equal(enToJa.targetLang, 'ja');
  assert.match(enToJa.match.translatedText, /救急車/);

  const jaToEn = translateOfflineAutoDetect({
    text: '医者が必要です。救急車を呼んでください。',
    langA: 'en',
    langB: 'ja',
    downloadedCodes: ['ja'],
  });
  assert.ok(jaToEn);
  assert.equal(jaToEn.speaker, 'b');
  assert.equal(jaToEn.sourceLang, 'ja');
  assert.equal(jaToEn.targetLang, 'en');
  assert.match(jaToEn.match.translatedText, /doctor/i);

  const bnToEn = translateOfflineAutoDetect({
    text: 'আমার একজন ডাক্তার দরকার। দয়া করে অ্যাম্বুলেন্স ডাকুন।',
    langA: 'en',
    langB: 'bn',
    downloadedCodes: ['bn'],
  });
  assert.ok(bnToEn);
  assert.equal(bnToEn.speaker, 'b');
  assert.match(bnToEn.match.translatedText, /ambulance/i);
});
