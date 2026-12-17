// Tatooine's published files, named where the scene reads them: each Ultra
// cut in models/tatooine/manifest.json and each 4K, 8K and 16-bit map in
// textures/tatooine/index.json gets `url`, its hashed address in the bucket
// (`https://assets.tilakpatell.com/<hash12>/<path>`), from the site's record
// of what is published (src/data/galaxyAssets.json, scripts/assets-publish.mjs).
// The scene asks that address first and the site's smaller cut if it fails
// (src/tatooine/land/propsDraw.js, surfaceTextures.js). A file not published
// keeps no `url`.
//
//   node scripts/tatooine/remote.mjs        after assets-publish.mjs, then commit both files
//
// withRemote({ manifest, index, published, base }) → { manifest, index, named }

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST, publishedPath } from '../lib/asset-manifest.mjs';
import { assetBase } from '../lib/bucket.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const MODELS = 'models/tatooine';
const TEXTURES = 'textures/tatooine';

export function withRemote({ manifest, index, published, base }) {
  let named = 0;
  const urlOf = (path, bytes) => {
    const e = published[path];
    if (!e || (bytes !== undefined && e.bytes !== bytes)) return null;
    named++;
    return `${base.replace(/\/+$/, '')}/${publishedPath(path, e.hash)}`;
  };
  const place = (row, path) => {
    const rest = { ...row };
    delete rest.url;
    const url = urlOf(path, row.bytes);
    return url ? { ...rest, url } : rest;
  };
  const models = Object.fromEntries(
    Object.entries(manifest).map(([name, entry]) => [
      name,
      entry?.cuts ? { ...entry, cuts: Object.fromEntries(Object.entries(entry.cuts).map(([tier, c]) => [tier, place(c, `${MODELS}/${c.file}`)])) } : entry,
    ]),
  );
  const surfaces = Object.fromEntries(
    Object.entries(index).map(([set, entry]) => [set, entry?.files ? { ...entry, files: entry.files.map((f) => place(f, `${TEXTURES}/${set}/${f.file}`)) } : entry]),
  );
  return { manifest: models, index: surfaces, named };
}

function main() {
  const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
  const files = { manifest: `public/${MODELS}/manifest.json`, index: `public/${TEXTURES}/index.json` };
  const r = withRemote({ manifest: read(files.manifest), index: read(files.index), published: read(MANIFEST), base: assetBase() });
  for (const k of ['manifest', 'index']) writeFileSync(join(ROOT, files[k]), `${JSON.stringify(r[k], null, 2)}\n`);
  console.log(`tatooine remote: ${r.named} files named by their bucket address`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
