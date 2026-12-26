import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectSpeakerSideFromTranscript,
  translateOfflineAutoDetect,
} from './bilingualAutoDetect.ts';
import type { OfflineLanguagePack } from './offlinePacks.ts';

function loadPackFromDisk(code: string): OfflineLanguagePack {
  const filePath = path.resolve(process.cwd(), 'public', 'packs', `${code}.v2.json`);
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as OfflineLanguagePack;
}

describe('bilingualAutoDetect', () => {
  it('distinguishes Japanese, Bengali, Arabic, Korean, and Chinese scripts', () => {
    expect(detectSpeakerSideFromTranscript('Excuse me, does this train stop at Kyoto?', 'en', 'ja')).toBe('a');
    expect(detectSpeakerSideFromTranscript('すみません、次の電車は何番線ですか？', 'en', 'ja')).toBe('b');
    expect(detectSpeakerSideFromTranscript('はい、京都駅に停まります。', 'ja', 'en')).toBe('a');
    expect(detectSpeakerSideFromTranscript('আমার একজন ডাক্তার দরকার।', 'en', 'bn')).toBe('b');
    expect(detectSpeakerSideFromTranscript('أحتاج إلى طبيب من فضلك', 'en', 'ar')).toBe('b');
    expect(detectSpeakerSideFromTranscript('의사가 필요합니다', 'en', 'ko')).toBe('b');
    expect(detectSpeakerSideFromTranscript('请问去机场的下一班快车在几号站台？', 'en', 'zh')).toBe('b');
  });

  it('distinguishes Latin-script language pairs including Polish', () => {
    expect(
      detectSpeakerSideFromTranscript('Necesito un médico, por favor llame a una ambulancia', 'en', 'es'),
    ).toBe('b');
    expect(detectSpeakerSideFromTranscript('Could we please review our meeting agenda?', 'en', 'es')).toBe('a');
    expect(
      detectSpeakerSideFromTranscript("Bonjour, j'ai une réservation pour deux personnes", 'en', 'fr'),
    ).toBe('b');
    expect(detectSpeakerSideFromTranscript('Bitte rufen Sie einen Krankenwagen', 'en', 'de')).toBe('b');
    expect(detectSpeakerSideFromTranscript('Potrzebuję lekarza. Proszę wezwać karetkę.', 'en', 'pl')).toBe('b');
  });

  it('translateOfflineAutoDetect translates bidirectionally using loaded JSON packs', () => {
    const packs = {
      ja: loadPackFromDisk('ja'),
      bn: loadPackFromDisk('bn'),
    };

    const enToJa = translateOfflineAutoDetect({
      text: 'I need a doctor please call an ambulance',
      langA: 'en',
      langB: 'ja',
      packsByCode: packs,
    });
    expect(enToJa?.speaker).toBe('a');
    expect(enToJa?.targetLang).toBe('ja');
    expect(enToJa?.match.translatedText).toMatch(/救急車/);

    const jaToEn = translateOfflineAutoDetect({
      text: '医者が必要です。救急車を呼んでください。',
      langA: 'en',
      langB: 'ja',
      packsByCode: packs,
    });
    expect(jaToEn?.speaker).toBe('b');
    expect(jaToEn?.match.translatedText).toMatch(/doctor/i);

    const bnToEn = translateOfflineAutoDetect({
      text: 'আমার একজন ডাক্তার দরকার। দয়া করে অ্যাম্বুলেন্স ডাকুন।',
      langA: 'en',
      langB: 'bn',
      packsByCode: packs,
    });
    expect(bnToEn?.speaker).toBe('b');
    expect(bnToEn?.match.translatedText).toMatch(/ambulance/i);
  });
});
