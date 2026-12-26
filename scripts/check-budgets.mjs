import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ASSETS_DIR = path.resolve(process.cwd(), 'dist/assets');

const BUDGETS = [
  { label: 'Main entry JS', pattern: /^index-.*\.js$/, maxGzipKb: 90 },
  { label: 'Firestore history chunk', pattern: /^historyStore-.*\.js$/, maxGzipKb: 150 },
  { label: 'Main CSS', pattern: /^index-.*\.css$/, maxGzipKb: 20 },
];

if (!fs.existsSync(ASSETS_DIR)) {
  console.error('FAIL  dist/assets does not exist. Run npm run build first.');
  process.exit(1);
}

const files = fs.readdirSync(ASSETS_DIR);
let failed = false;

for (const budget of BUDGETS) {
  const match = files.find((name) => budget.pattern.test(name));
  if (!match) {
    console.error(`FAIL  ${budget.label}: no file matching ${budget.pattern}`);
    failed = true;
    continue;
  }
  const raw = fs.readFileSync(path.join(ASSETS_DIR, match));
  const gzipKb = zlib.gzipSync(raw).byteLength / 1024;
  if (gzipKb > budget.maxGzipKb) {
    console.error(
      `FAIL  ${budget.label} (${match}): ${gzipKb.toFixed(2)} KB gz > ${budget.maxGzipKb} KB budget`,
    );
    failed = true;
  } else {
    console.log(
      `PASS  ${budget.label} (${match}): ${gzipKb.toFixed(2)} KB gz <= ${budget.maxGzipKb} KB budget`,
    );
  }
}

if (failed) {
  process.exit(1);
}
