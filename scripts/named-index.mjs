// Writes src/lib/land/flight/named/index.js: one import a file of that folder (every file but index.js and
// tests), sorted by name, gathered into ROWS. A named world is a file in the folder; this makes its line, so no
// one writes the index by hand. src/lib/land/flight/named/index.test.js fails when the index and the folder differ.
//
//   node scripts/named-index.mjs           write it
//   node scripts/named-index.mjs --check   say whether it is current (exit 1 if not)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { namedIndexText, NAMED_DIR } from './lib/named-index.mjs';

const dir = fileURLToPath(new URL(`../${NAMED_DIR}/`, import.meta.url));
const want = namedIndexText(dir);
const at = `${dir}index.js`;
if (process.argv.includes('--check')) {
  const ok = readFileSync(at, 'utf8') === want;
  console.log(ok ? 'named index: current' : 'named index: out of date, run node scripts/named-index.mjs');
  process.exit(ok ? 0 : 1);
}
writeFileSync(at, want);
console.log(`named index: ${at}`);
