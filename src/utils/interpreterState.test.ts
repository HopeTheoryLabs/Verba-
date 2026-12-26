import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildOneTapPhrasesForPair,
  createSampleConversation,
  finalizeLiveDraftTurns,
  formatTranscriptExport,
  mergeStreamingText,
  swapLanguagePair,
  upsertLiveDraftTurn,
} from './interpreterState.ts';
import type { OfflineLanguagePack } from './offlinePacks.ts';

describe('interpreterState', () => {
  it('swaps language pairs and merges streaming transcript chunks cleanly', () => {
    expect(swapLanguagePair('en', 'ja')).toEqual(['ja', 'en']);
    expect(mergeStreamingText('', 'Hello')).toBe('Hello');
    expect(mergeStreamingText('Hello', 'world')).toBe('Hello world');
    expect(mergeStreamingText('Hello world', '!')).toBe('Hello world!');
    expect(mergeStreamingText('こんにちは', '世界')).toBe('こんにちは世界');
    expect(mergeStreamingText('Hello', 'Hello traveler')).toBe('Hello traveler');
  });

  it('upserts and finalizes live draft turns', () => {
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
    expect(turns).toHaveLength(1);
    expect(turns[0]?.sourceText).toBe('Where is the gate?');
    expect(turns[0]?.translatedText).toBe('¿Dónde está la puerta?');
    expect(turns[0]?.isLiveDraft).toBe(true);

    const finalized = finalizeLiveDraftTurns(turns);
    expect(finalized[0]?.isLiveDraft).toBe(false);
  });

  it('builds dynamic One-Tap phrases tailored to the active language pair (never hardcoded to Japanese)', () => {
    const esPack = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public', 'packs', 'es.v2.json'), 'utf-8'),
    ) as OfflineLanguagePack;

    const withPack = buildOneTapPhrasesForPair('en', 'es', { es: esPack });
    expect(withPack.length).toBeGreaterThan(0);
    expect(withPack.every((p) => p.targetLang === 'es')).toBe(true);
    expect(withPack[0]?.translatedText).toMatch(/médico|ambulancia|alergia/i);

    const withoutPack = buildOneTapPhrasesForPair('en', 'fr', {});
    expect(withoutPack[0]?.targetLang).toBe('fr');
    expect(withoutPack[0]?.translatedText).toMatch(/Excusez-moi/i);
    expect(withoutPack.slice(1).every((p) => p.requiresLiveTranslation)).toBe(true);
  });

  it('creates language-aware sample conversation and exports TXT, MD, and JSON cleanly', () => {
    const sample = createSampleConversation('en', 'ar');
    expect(sample).toHaveLength(1);
    expect(sample[0]?.targetLang).toBe('ar');

    const txt = formatTranscriptExport(sample, 'txt');
    expect(txt.extension).toBe('txt');
    expect(txt.content).toContain('English → Arabic');

    const md = formatTranscriptExport(sample, 'md');
    expect(md.extension).toBe('md');
    expect(md.content).toContain('# Verba Conversation Transcript');

    const json = formatTranscriptExport(sample, 'json');
    expect(json.extension).toBe('json');
    const parsed = JSON.parse(json.content) as { turnCount: number };
    expect(parsed.turnCount).toBe(1);
  });
});
