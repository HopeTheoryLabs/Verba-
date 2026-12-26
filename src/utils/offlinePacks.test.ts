import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getLanguageByCode,
  getLanguageDirection,
  isSupportedLanguageCode,
  TRAVEL_LANGUAGES,
} from './languages.ts';
import {
  calculatePackBytes,
  formatBytesCompact,
  getDownloadedPackEntries,
  translateOfflineWithPacks,
  type OfflineLanguagePack,
  type OfflinePackManifest,
} from './offlinePacks.ts';
import { generateWaveBarHeights } from './waveform.ts';

const PACKS_DIR = path.resolve(process.cwd(), 'public', 'packs');

describe('real downloadable offline packs & manifest integrity', () => {
  it('ships valid JSON packs for all 18 non-English supported languages matching manifest bytes', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(PACKS_DIR, 'manifest.json'), 'utf-8'),
    ) as OfflinePackManifest;

    const nonEnglishCodes = TRAVEL_LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');
    expect(manifest.packs.length).toBe(nonEnglishCodes.length);

    for (const item of manifest.packs) {
      const filename = path.basename(item.url);
      const fullPath = path.join(PACKS_DIR, filename);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBe(item.bytes);

      const pack = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as OfflineLanguagePack;
      expect(pack.langCode).toBe(item.langCode);
      expect(pack.entries.length).toBe(item.phraseCount);
      expect(calculatePackBytes(pack)).toBeGreaterThan(500);

      const categories = new Set(pack.entries.map((e) => e.category));
      expect(categories.has('medical')).toBe(true);
      expect(categories.has('emergency')).toBe(true);
      expect(categories.has('transit')).toBe(true);
      expect(categories.has('business')).toBe(true);
    }
  });

  it('translates forward, reverse, and two-pack pivots using downloaded JSON packs', () => {
    const ja = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, 'ja.v2.json'), 'utf-8')) as OfflineLanguagePack;
    const es = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, 'es.v2.json'), 'utf-8')) as OfflineLanguagePack;
    const bn = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, 'bn.v2.json'), 'utf-8')) as OfflineLanguagePack;

    const enToJa = translateOfflineWithPacks({
      text: 'I need a doctor and an ambulance',
      sourceLang: 'en',
      targetLang: 'ja',
      packsByCode: { ja },
    });
    expect(enToJa?.category).toBe('medical');
    expect(enToJa?.translatedText).toMatch(/救急車/);

    const missingPack = translateOfflineWithPacks({
      text: 'I need a doctor',
      sourceLang: 'en',
      targetLang: 'es',
      packsByCode: { ja },
    });
    expect(missingPack).toBeNull();

    const pivotBnToJa = translateOfflineWithPacks({
      text: 'আমার একজন ডাক্তার দরকার।',
      sourceLang: 'bn',
      targetLang: 'ja',
      packsByCode: { bn, ja },
    });
    expect(pivotBnToJa?.translatedText).toMatch(/医者/);
    expect(pivotBnToJa?.usedPackCodes).toEqual(['bn', 'ja']);

    const medicalRows = getDownloadedPackEntries({ ja, es }, 'medical', '');
    expect(medicalRows.length).toBeGreaterThanOrEqual(6);
    expect(medicalRows.every((r) => r.category === 'medical')).toBe(true);
  });

  it('validates language metadata, RTL direction, byte formatting, and waveform generation', () => {
    expect(isSupportedLanguageCode('bn-BD')).toBe(true);
    expect(getLanguageByCode('bn').nativeName).toBe('বাংলা');
    expect(getLanguageDirection('ar')).toBe('rtl');
    expect(getLanguageDirection('en')).toBe('ltr');
    expect(formatBytesCompact(4096)).toBe('4.0 KB');

    const silent = generateWaveBarHeights(0, 12, 0);
    expect(silent).toHaveLength(12);
    expect(silent.every((h) => h >= 0.18 && h <= 0.25)).toBe(true);

    const active = generateWaveBarHeights(0.9, 12, 1.2);
    expect(Math.max(...active)).toBeGreaterThan(0.65);
  });
});
