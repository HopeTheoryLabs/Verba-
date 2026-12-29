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

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const SW_PATH = path.join(DIST_DIR, 'sw.js');
const MAX_PRECACHE_KB = 2048;

if (fs.existsSync(SW_PATH)) {
  const swSource = fs.readFileSync(SW_PATH, 'utf8');
  const urlMatches = [...swSource.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
  const uniqueUrls = [...new Set(urlMatches)];
  let totalBytes = 0;
  for (const rel of uniqueUrls) {
    const filePath = path.join(DIST_DIR, rel);
    if (fs.existsSync(filePath)) {
      totalBytes += fs.statSync(filePath).size;
    }
  }
  const precacheKb = totalBytes / 1024;
  if (precacheKb > MAX_PRECACHE_KB) {
    console.error(
      `FAIL  PWA precache (${uniqueUrls.length} files): ${precacheKb.toFixed(1)} KB > ${MAX_PRECACHE_KB} KB budget`,
    );
    failed = true;
  } else {
    console.log(
      `PASS  PWA precache (${uniqueUrls.length} files): ${precacheKb.toFixed(1)} KB <= ${MAX_PRECACHE_KB} KB budget`,
    );
  }
}

if (failed) {
  process.exit(1);
}
