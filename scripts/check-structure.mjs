import fs from 'node:fs';
import path from 'node:path';

const MAX_COMPONENT_LINES = 400;
const COMPONENTS_DIR = path.resolve(process.cwd(), 'src/components');

const files = fs
  .readdirSync(COMPONENTS_DIR)
  .filter((name) => name.endsWith('.tsx'))
  .toSorted();

let failed = false;
for (const file of files) {
  const fullPath = path.join(COMPONENTS_DIR, file);
  const lines = fs.readFileSync(fullPath, 'utf8').split('\n').length;
  if (lines > MAX_COMPONENT_LINES) {
    console.error(`FAIL  src/components/${file}: ${lines} lines (max ${MAX_COMPONENT_LINES})`);
    failed = true;
  } else {
    console.log(`PASS  src/components/${file}: ${lines} lines`);
  }
}

if (failed) {
  process.exit(1);
}
