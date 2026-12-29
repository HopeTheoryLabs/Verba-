import assert from 'node:assert/strict';
import test from 'node:test';
import {
  escapeCsvCell,
  formatFavoritesExport,
  formatTranscript,
} from './exportTranscript.ts';
import type { FavoritePhrase } from './favorites.ts';
import type { ConversationTurn } from './interpreterState.ts';

const SAMPLE_TURNS: ConversationTurn[] = [
  {
    id: 'turn-1',
    speaker: 'a',
    sourceLang: 'en',
    targetLang: 'ja',
    sourceText: 'Where is the airport train, please?',
    translatedText: '空港行きの電車はどこですか？',
    pronunciation: 'Kūkō-yuki no densha wa doko desu ka?',
    culturalNote: 'Polite transit phrasing',
    tone: 'polite',
    timestamp: '09:15',
  },
  {
    id: 'turn-2',
    speaker: 'b',
    sourceLang: 'ja',
    targetLang: 'en',
    sourceText: '3番ホームです。',
    translatedText: '=SUM(A1:A2) Platform 3, "express" line',
    timestamp: '09:16',
  },
];

const SAMPLE_FAVORITES: FavoritePhrase[] = [
  {
    id: 'fav-1',
    key: 'en|es|i have an allergy|tengo una alergia',
    sourceLang: 'en',
    targetLang: 'es',
    sourceText: 'I have an allergy',
    translatedText: 'Tengo una alergia',
    pronunciation: 'TEN-go OO-na ah-LEHR-hee-ah',
    tone: 'polite',
    savedAt: '2026-12-28T10:00:00.000Z',
  },
];

test('escapeCsvCell handles commas, quotes, newlines, and spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('plain text'), 'plain text');
  assert.equal(escapeCsvCell('a, b'), '"a, b"');
  assert.equal(escapeCsvCell('say "hello"'), '"say ""hello"""');
  assert.equal(escapeCsvCell('=1+1'), "'=1+1");
  assert.equal(escapeCsvCell('+CMD()'), "'+CMD()");
  assert.equal(escapeCsvCell('-2+3'), "'-2+3");
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
});

test('formatTranscript produces valid Markdown, Plain Text, CSV, and JSON exports', () => {
  const exportedAt = '2026-12-28T12:00:00.000Z';

  const md = formatTranscript(SAMPLE_TURNS, 'en', 'ja', 'md', exportedAt);
  assert.equal(md.filename, 'verba-en-ja.md');
  assert.match(md.content, /^# Verba Transcript — English ↔ Japanese/);
  assert.match(md.content, /> \*\*空港行きの電車はどこですか？\*\*/);
  assert.match(md.content, /Kūkō-yuki no densha wa doko desu ka\?/);

  const txt = formatTranscript(SAMPLE_TURNS, 'en', 'ja', 'txt', exportedAt);
  assert.equal(txt.filename, 'verba-en-ja.txt');
  assert.match(txt.content, /#01 \[09:15\] English → Japanese \(polite\)/);
  assert.match(txt.content, /Translation: 空港行きの電車はどこですか？/);

  const csv = formatTranscript(SAMPLE_TURNS, 'en', 'ja', 'csv', exportedAt);
  assert.equal(csv.filename, 'verba-en-ja.csv');
  assert.ok(csv.content.startsWith('\uFEFFindex,timestamp,speaker,source_lang,target_lang'));
  assert.match(csv.content, /"'=SUM\(A1:A2\) Platform 3, ""express"" line"/);

  const json = formatTranscript(SAMPLE_TURNS, 'en', 'ja', 'json', exportedAt);
  assert.equal(json.filename, 'verba-en-ja.json');
  const parsed = JSON.parse(json.content) as {
    schemaVersion: string;
    turnCount: number;
    turns: { translatedText: string }[];
  };
  assert.equal(parsed.schemaVersion, '1.0');
  assert.equal(parsed.turnCount, 2);
  assert.equal(parsed.turns[0].translatedText, '空港行きの電車はどこですか？');
});

test('formatFavoritesExport serializes starred phrasebook across Markdown, CSV, and JSON', () => {
  const exportedAt = '2026-12-28T12:00:00.000Z';

  const md = formatFavoritesExport(SAMPLE_FAVORITES, 'md', exportedAt);
  assert.equal(md.filename, 'verba-starred-phrases.md');
  assert.match(md.content, /^# Verba Starred Phrasebook/);
  assert.match(md.content, /Tengo una alergia/);

  const csv = formatFavoritesExport(SAMPLE_FAVORITES, 'csv', exportedAt);
  assert.equal(csv.filename, 'verba-starred-phrases.csv');
  assert.match(csv.content, /saved_at,source_lang,target_lang/);
  assert.match(csv.content, /I have an allergy,Tengo una alergia/);

  const json = formatFavoritesExport(SAMPLE_FAVORITES, 'json', exportedAt);
  const parsed = JSON.parse(json.content) as { kind: string; phraseCount: number };
  assert.equal(parsed.kind, 'starred-phrasebook');
  assert.equal(parsed.phraseCount, 1);
});
