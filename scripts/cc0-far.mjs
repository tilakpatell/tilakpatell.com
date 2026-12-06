// Far copies of the CC0 props (public/games/models, made by scripts/cc0.mjs):
// each named model simplified again to a fraction of its triangles and
// written beside it as <name>-far.glb, its geometry only (positions, normals
// and UVs, meshopt-compressed: 8 to 17 KB each). A game draws the far copy in
// the near model's own materials past the distance where the difference
// shows (Roll out: rollout/world.js). Nothing is downloaded: it reads the
// committed models. Each far copy gets its row in public/games/credits.json,
// its model's with what was kept.
//
//   node scripts/cc0-far.mjs            every model in FAR
//   node scripts/cc0-far.mjs street-lamp shrub
//
// Prints each model's triangles before and after and the bytes written.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const DIR = fileURLToPath(new URL('../public/games/models/', import.meta.url));
const CREDITS = fileURLToPath(new URL('../public/games/credits.json', import.meta.url));

// name: [the share of its triangles kept, how far the surface may stray
// (relative to the model's size)]
export const FAR = {
  'street-lamp': [0.1, 0.01],
  'trash-can': [0.12, 0.02],
  'utility-box': [0.15, 0.02],
  shrub: [0.2, 0.05],
  'quiver-tree': [0.35, 0.03],
  brush: [0.2, 0.05],
};

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FAR);
  const credits = JSON.parse(readFileSync(CREDITS, 'utf8'));
  for (const name of names) {
    if (!FAR[name]) throw new Error(`no far copy is listed for ${name}`);
    const [ratio, error] = FAR[name];
    const doc = await io.read(`${DIR}${name}.glb`);
    doc.getLogger().setVerbosity?.(3);
    const before = triangles(doc);
    await doc.transform(weld({}), simplify({ simplifier: MeshoptSimplifier, ratio, error }));
    // geometry only: the near model's materials are worn at run time
    for (const t of doc.getRoot().listTextures()) t.dispose();
    for (const m of doc.getRoot().listMaterials()) m.dispose();
    await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const out = `${DIR}${name}-far.glb`;
    await io.write(out, doc);
    const after = triangles(doc);
    console.log(`${name}: ${before} → ${after} triangles, ${statSync(out).size} bytes`);
    credits[`models/${name}-far`] = { ...credits[`models/${name}`], size: `the model’s far copy: its geometry only, ${after} of its ${before} triangles` };
  }
  writeFileSync(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
