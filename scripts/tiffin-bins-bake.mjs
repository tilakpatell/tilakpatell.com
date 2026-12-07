// Settles the Tiffin Room's pans by physics and writes where every piece came
// to rest (scripts/lib/tiffin-binbake.mjs says how), into
// src/components/dickansh/tiffin/binsettle.json, which the game reads
// (bins.js). Run it after changing a pan's look or a piece's shape in
// binlooks.js: binsettle.test.js fails until it is run.
//
//   node scripts/tiffin-bins-bake.mjs            every pan
//   node scripts/tiffin-bins-bake.mjs okra fish  just these, the rest kept
//
// Vite loads the bake (its SSR loader), as the tests do, so Rapier's binary
// comes through the site's own plugin (docs/stack/physics-rapier.md).

import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/components/dickansh/tiffin/binsettle.json';
const only = process.argv.slice(2);
const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'warn' });
try {
  const { bake, baked } = await vite.ssrLoadModule('/scripts/lib/tiffin-binbake.mjs');
  const old = JSON.parse(readFileSync(FILE, 'utf8'));
  const ids = only.length ? only : undefined;
  for (const id of only) if (!baked(id)) throw new Error(`${id}: no pan of that name settles`);
  const t0 = Date.now();
  const bins = { ...(only.length ? old.bins : {}), ...(await bake(ids, (line) => console.log(line))) };
  const sorted = Object.fromEntries(Object.keys(bins).sort().map((k) => [k, bins[k]]));
  // (one pan to a line, its numbers on it: the file stays a few lines long)
  const body = Object.entries(sorted).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  writeFileSync(FILE, `{\n  "note": "${old.note}",\n  "bins": {\n${body}\n  }\n}\n`);
  console.log(`baked ${Object.keys(sorted).length} pans in ${((Date.now() - t0) / 1000).toFixed(1)} s → ${FILE}`);
} finally {
  await vite.close();
}
