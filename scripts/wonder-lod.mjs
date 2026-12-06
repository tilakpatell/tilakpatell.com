// The planet flight's wonders' light copies: for each model Meshy made
// (public/models/flight/wonders/<kind>.glb, scripts/meshy-wonders.mjs), a
// copy beside it (<kind>.lod1.glb) that the flight draws past the cells next
// to the ship (expanse/flight/wonderScene.js). A wonder stands by the dozen
// out to six cells, each model 8,000 to 9,000 triangles: all of them drawn
// whole came to more than a million at mid. Seen a cell or more away, a
// wonder is its silhouette and its colours, so the copy is cut to `TRIS`
// triangles by meshoptimizer's sloppy simplifier (topology and UV seams
// ignored: the careful one can't get past a generated model's seams), with
// its colours read off its maps first and baked to its corners
// (galaxy-surface-lod.mjs's coloursOf and bakeColours). The maps go.
//
//   node scripts/wonder-lod.mjs            every wonder
//   node scripts/wonder-lod.mjs isle arch  just these
//
// One line per kind says what it made.

import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { bakeColours, coloursOf, triangles } from './galaxy-surface-lod.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public', 'models', 'flight', 'wonders');
export const KINDS = ['arch', 'bones', 'colonnade', 'henge', 'isle'];
export const TRIS = 500; // a light copy's triangles, about: a sixteenth of its model's

const io = async () => {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
};

// every primitive cut to about `tris` triangles, positions alone
function cut(doc, tris) {
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      if (!idx || !pos || p.getMode() !== 4) continue;
      const indices = Uint32Array.from(idx.getArray());
      // (no error limit: the count is what's asked for)
      const [out] = MeshoptSimplifier.simplifySloppy(indices, Float32Array.from(pos.getArray()), 3, null, tris * 3, 1);
      idx.setArray(pos.getCount() > 65535 ? out : Uint16Array.from(out));
      compactPrimitive(p);
    }
}

export async function makeWonderLod(kind, { tris = TRIS } = {}) {
  const node = await io();
  const from = join(DIR, `${kind}.glb`);
  const to = join(DIR, `${kind}.lod1.glb`);
  const doc = await node.read(from);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const whole = triangles(doc);
  await doc.transform(dequantize());
  const colours = await coloursOf(doc);
  cut(doc, tris);
  bakeColours(doc, colours);
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await node.write(to, doc);
  return { kind, whole, low: triangles(doc), bytes: statSync(to).size };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const asked = process.argv.slice(2);
  for (const kind of asked.length ? asked : KINDS) {
    const r = await makeWonderLod(kind);
    console.log(`${kind.padEnd(10)} ${r.whole} → ${r.low} triangles, ${Math.round(r.bytes / 1024)} KB`);
  }
}
