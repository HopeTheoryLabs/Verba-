/**
 * Exports all bundled offline phrasebook packs into a UTF-8 BOM CSV spreadsheet
 * ready for native-speaker and medical-reviewer sign-off (WP 1.8).
 *
 * Usage:
 *   npm run export:phrases-csv -- docs/offline-phrase-review.csv
 *   npx tsx scripts/export-offline-review-csv.mjs > phrases.csv
 */

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { getLanguageByCode } from '../src/utils/languages.ts';
import { OFFLINE_LANGUAGE_PACKS } from '../src/utils/offlinePacks.ts';

function csvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const HEADER = [
  'lang_code',
  'lang_name',
  'region_label',
  'pack_version',
  'category',
  'phrase_id',
  'english',
  'translated',
  'pronunciation',
  'note',
  'reviewer_1_ok',
  'reviewer_2_ok',
  'medical_reviewer_ok',
  'corrections',
];

const rows = [HEADER.join(',')];
let totalPhrases = 0;

for (const pack of OFFLINE_LANGUAGE_PACKS) {
  const langName = getLanguageByCode(pack.langCode).name;
  for (const phrase of pack.entries) {
    totalPhrases += 1;
    rows.push(
      [
        pack.langCode,
        langName,
        pack.regionLabel,
        pack.version,
        phrase.category,
        phrase.id,
        phrase.english,
        phrase.translated,
        phrase.pronunciation ?? '',
        phrase.note ?? '',
        '',
        '',
        phrase.category === 'medical' || phrase.category === 'emergency' ? 'REQUIRED' : 'n/a',
        '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
}

// UTF-8 BOM ensures Excel/Google Sheets preserves Bengali, Arabic, Japanese, Korean, and Chinese scripts.
const csv = `\uFEFF${rows.join('\r\n')}\r\n`;
const outArg = process.argv[2];

if (outArg) {
  const outPath = path.resolve(process.cwd(), outArg);
  writeFileSync(outPath, csv, 'utf8');
  console.log(
    `Exported ${totalPhrases} phrases across ${OFFLINE_LANGUAGE_PACKS.length} packs to ${outPath}`,
  );
} else {
  process.stdout.write(csv);
}
