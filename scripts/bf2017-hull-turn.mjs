// A kind's hull bin turned a half turn about y, for a fleet row whose kit
// turn changed by π (scripts/bf2017-fleet.mjs; 2026-12-15, the MC80, the
// Lucrehulk and the Arquitens, which flew stern first): the shapes the game's
// kit gave, kept, and put the way the model now faces, where remaking them
// (scripts/bf2017-hulls.mjs) needs the export's Havok headers. Reads
// public/models/galaxy/hulls/<kind>.bin, or the bucket's published copy by
// src/data/galaxyAssets.json's hash; writes public/. A bin the bucket serves
// is published again after (node scripts/assets-publish.mjs --only 'models/galaxy/hulls/<kind>.bin').
//
//   node scripts/bf2017-hull-turn.mjs <kind> [<kind> …]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packHull, readHull } from '../src/lib/physics/shapesBin.js';
import { halfTurn } from './lib/hull-turn.mjs';
import { PUBLIC } from './lib/bucket.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const published = JSON.parse(readFileSync(join(ROOT, 'src/data/galaxyAssets.json'), 'utf8'));
for (const kind of process.argv.slice(2)) {
  const path = `models/galaxy/hulls/${kind}.bin`;
  const local = join(ROOT, 'public', path);
  let bytes;
  if (existsSync(local)) bytes = readFileSync(local);
  else if (published[path]) {
    const r = await fetch(`${PUBLIC}/${published[path].hash}/${path}`);
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    bytes = Buffer.from(await r.arrayBuffer());
  } else throw new Error(`${kind}: no hull bin here or in the bucket`);
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const out = Buffer.from(packHull(halfTurn(readHull(ab))));
  writeFileSync(local, out);
  console.log(`${kind}: ${out.length} bytes, turned a half turn → public/${path}`);
}
