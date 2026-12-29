import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectDefaultLanguageCode,
  detectDefaultLanguagePair,
  getLanguageByCode,
  languageLabel,
  sanitizeVoicePreset,
  textAttributes,
} from './languages';

test('defaults to Bengali (bn) for explicit Bengali locales (Bangladesh & West Bengal)', () => {
  assert.equal(detectDefaultLanguageCode({ locales: ['bn-BD'], timeZone: 'Asia/Dhaka' }), 'bn');
  assert.equal(detectDefaultLanguageCode({ locales: ['bn-IN'], timeZone: 'Asia/Kolkata' }), 'bn');
  assert.equal(detectDefaultLanguageCode({ locales: ['bn'], timeZone: 'UTC' }), 'bn');
});

test('defaults to Bengali (bn) for Bangladeshi users running an English browser UI', () => {
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Dhaka' }), 'bn');
  assert.equal(
    detectDefaultLanguageCode({ locales: ['en-GB', 'bn-BD'], timeZone: 'Europe/London' }),
    'bn',
  );
  assert.equal(detectDefaultLanguageCode({ locales: ['en-BD'], timeZone: 'UTC' }), 'bn');
});

test('pairs Bengali Language A with English Language B without collision', () => {
  assert.deepEqual(detectDefaultLanguagePair({ locales: ['en-US'], timeZone: 'Asia/Dhaka' }), {
    sourceLang: 'bn',
    targetLang: 'en',
  });
});

test('resolves respective default languages for international countries via locale or timezone', () => {
  assert.equal(detectDefaultLanguageCode({ locales: ['ja-JP'], timeZone: 'Asia/Tokyo' }), 'ja');
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Tokyo' }), 'ja');
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Dubai' }), 'ar');
  assert.equal(
    detectDefaultLanguageCode({ locales: ['es-MX'], timeZone: 'America/Mexico_City' }),
    'es',
  );
  assert.equal(detectDefaultLanguageCode({ locales: ['fr-FR'], timeZone: 'Europe/Paris' }), 'fr');
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Kolkata' }), 'hi');
  assert.equal(
    detectDefaultLanguageCode({ locales: ['zh-Hans-CN'], timeZone: 'Asia/Shanghai' }),
    'zh',
  );
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Europe/Berlin' }), 'de');
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Seoul' }), 'ko');
  assert.equal(
    detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'America/Sao_Paulo' }),
    'pt',
  );
  assert.equal(
    detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Europe/Istanbul' }),
    'tr',
  );
  assert.equal(detectDefaultLanguageCode({ locales: ['en-US'], timeZone: 'Asia/Jakarta' }), 'id');
});

test('defaults to Bengali -> English when no other non-English country locale is matched', () => {
  assert.deepEqual(
    detectDefaultLanguagePair({ locales: ['en-US'], timeZone: 'America/New_York' }),
    {
      sourceLang: 'bn',
      targetLang: 'en',
    },
  );
  assert.deepEqual(detectDefaultLanguagePair({ locales: ['en-GB'], timeZone: 'Europe/London' }), {
    sourceLang: 'bn',
    targetLang: 'en',
  });
});

test('sanitizes voice presets and resolves RTL/LTR text attributes cleanly', () => {
  assert.equal(sanitizeVoicePreset('Kore'), 'Kore');
  assert.equal(sanitizeVoicePreset('unknown'), 'mirror');
  assert.equal(languageLabel(getLanguageByCode('en')), 'English');
  assert.equal(languageLabel(getLanguageByCode('bn')), 'Bengali (বাংলা)');
  assert.deepEqual(textAttributes('ar'), { lang: 'ar-SA', dir: 'rtl' });
  assert.deepEqual(textAttributes('bn'), { lang: 'bn-BD', dir: 'ltr' });
});
