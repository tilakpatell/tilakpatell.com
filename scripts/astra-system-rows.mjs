// Take the rows the port of Astra's system generator is held to
// (src/lib/space/astra/): for a fixed list of addresses, the star, planet or
// moon Astra's OWN modules make, as plain numbers.
//   node scripts/astra-system-rows.mjs /path/to/astra-universe
// The source must be at the revision scripts/astra-explorer.mjs pins. Astra's
// files are copied to a scratch folder inside this repository only so their
// `three` import resolves, run there untouched, and removed. The catalogue
// they read is Astra's own assets. Writes src/lib/space/astra/fixtures/rows.json.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(process.argv[2] ?? '../astra-universe');
const rev = 'a9405eea79a0c5eb35ab15815c33041b133496f2';
assert.equal(execFileSync('git', ['-C', source, 'rev-parse', 'HEAD']).toString().trim(), rev, 'the Astra checkout is not at the pinned revision');

const scratch = join(root, 'node_modules/.cache/astra-system-rows');
rmSync(scratch, { recursive: true, force: true });
mkdirSync(scratch, { recursive: true });
for (const file of ['catalog.js', 'generate.js', 'worlds.js', 'elements.js', 'astronomy.js', 'fieldstars.js', 'expedition.js', 'darksites.js', 'quasar.js', 'icon.js']) cpSync(join(source, 'src', file), join(scratch, file));

// (Astra's loader fetches its assets: here a file is its own address)
globalThis.fetch = async (url) => new Response(readFileSync(url));
try {
  const at = (file) => pathToFileURL(join(scratch, file)).href;
  const { catalogs } = await import(at('catalog.js'));
  const { lookup } = await import(at('expedition.js'));
  const { ADDRESSES, plain } = await import(pathToFileURL(join(root, 'src/lib/space/astra/plain.js')).href);
  await catalogs(Object.fromEntries(['hyg', 'exoplanets', 'galaxies', 'quasars'].map((f) => [f, join(source, 'assets', `${f}.gz`)])));
  const rows = {};
  for (const id of ADDRESSES) {
    const row = plain(lookup(id));
    assert.ok(row, `Astra has no place at ${id}`);
    rows[id] = row;
  }
  writeFileSync(join(root, 'src/lib/space/astra/fixtures/rows.json'), `${JSON.stringify({ rev, rows })}\n`);
  console.log(`${ADDRESSES.length} rows from Astra at ${rev.slice(0, 7)}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
