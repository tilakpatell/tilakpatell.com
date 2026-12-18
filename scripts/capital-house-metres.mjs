// The Star Destroyer's gun house (public/models/imperial/turrets/turbolaser*.glb, the site's own, made by
// scripts/imperial-turret.mjs) put into metres, as docs/health/SCALE.md asks of every file: nothing remodelled.
// For each cut, its positions are taken out of their quantized form and its nodes' transforms are applied, at the
// scale that makes the house 26 m on its longer side (lib/capital/destroyerHardpoints.js's TURRET.span), and its
// parts are named as the site's gun kit names them:
//
//   Imperial turbolaser   the root, unscaled; its extras' `pitchAt` (the barrels' trunnion) in metres
//     Turret              turns about its own +Y at the origin (the middle of the drum it stands on)
//       House             the house's mesh
//       Barrels           stands at the trunnion and lifts about its own +X; the barrels' mesh about it
//         Muzzle_0 … _7   the eight mouths, found from the barrels' own points (./capital/houseMetres.mjs, tested):
//                         the upper row first, each row from port to starboard
//
//   node scripts/capital-house-metres.mjs [--check]   (run on the files as scripts/imperial-turret.mjs leaves them)
//     --check: write nothing; fail unless each cut is 26 m on its longer side, unscaled, and names its eight muzzles
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { muzzlesOf } from './capital/houseMetres.mjs';

export const SPAN = 26; // metres: the house's longer side (destroyerHardpoints.js's TURRET.span)
const CUTS = ['turbolaser.glb', 'turbolaser.lo.glb'];
const check = process.argv.includes('--check');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const apply = (m, v) => [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]);
const turn = (m, v) => {
  const w = [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]);
  const n = Math.hypot(...w) || 1;
  return w.map((x) => x / n);
};

// a mesh node's points baked through its transform, scaled by s and moved by −at
function bake(node, s, at = [0, 0, 0]) {
  const m = node.getMatrix();
  const points = [];
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const out = new Float32Array(pos.getCount() * 3);
    const v = [];
    for (let i = 0; i < pos.getCount(); i++) {
      const w = apply(m, pos.getElement(i, v)).map((x, k) => x * s - at[k]);
      out.set(w, i * 3);
      points.push(w);
    }
    pos.setArray(out).setNormalized(false);
    for (const [semantic, size] of [['NORMAL', 3], ['TANGENT', 4]]) {
      const a = prim.getAttribute(semantic);
      if (!a) continue;
      const arr = new Float32Array(a.getCount() * size);
      for (let i = 0; i < a.getCount(); i++) {
        const e = a.getElement(i, v);
        arr.set(turn(m, e), i * size);
        if (size === 4) arr[i * 4 + 3] = e[3];
      }
      a.setArray(arr).setNormalized(false);
    }
  }
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  return points;
}

const extent = (points, k) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));

let bad = 0;
for (const cut of CUTS) {
  const path = `public/models/imperial/turrets/${cut}`;
  const doc = await io.read(path);
  const nodes = doc.getRoot().listNodes();
  const byName = (n) => nodes.find((x) => x.getName() === n);
  const [root, house, barrels] = [byName('Imperial turbolaser'), byName('House'), byName('Barrels')];
  if (!root || !house || !barrels) throw new Error(`${path}: not the house as scripts/imperial-turret.mjs makes it`);
  if (check) {
    const muzzles = nodes.filter((n) => /^Muzzle_\d+$/.test(n.getName())).length;
    const turret = byName('Turret');
    const points = [];
    for (const n of [house, barrels]) {
      const m = n.getWorldMatrix();
      for (const prim of n.getMesh().listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        for (let i = 0; i < pos.getCount(); i++) points.push(apply(m, pos.getElement(i, [])));
      }
    }
    const houseOnly = [];
    const hm = house.getWorldMatrix();
    for (const prim of house.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      for (let i = 0; i < pos.getCount(); i++) houseOnly.push(apply(hm, pos.getElement(i, [])));
    }
    const span = Math.max(extent(houseOnly, 0), extent(houseOnly, 2));
    const unscaled = [root, turret, house, barrels].every((n) => n && n.getScale().every((x) => x === 1));
    const ok = Math.abs(span - SPAN) < 0.01 && muzzles === 8 && unscaled;
    console.log(`${path}: the house ${span.toFixed(3)} m on its longer side, ${muzzles} muzzles, ${unscaled ? 'unscaled' : 'scaled nodes'}${ok ? '' : ' — FAILS'}`);
    if (!ok) bad++;
    continue;
  }
  if (byName('Turret')) {
    console.log(`${path}: in metres already`);
    continue;
  }
  await doc.transform(dequantize());
  // the scale: the house's longer side, as the file stands, to SPAN metres
  const raw = [];
  const hm = house.getMatrix();
  for (const prim of house.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i++) raw.push(apply(hm, pos.getElement(i, [])));
  }
  const s = SPAN / Math.max(extent(raw, 0), extent(raw, 2));
  const extras = root.getExtras();
  const pivot = (extras.pitchAt ?? [0, 0.31, -0.55]).map((x) => x * s);
  bake(house, s);
  const points = bake(barrels, s, pivot);
  const turret = doc.createNode('Turret');
  root.removeChild(house).removeChild(barrels);
  turret.addChild(house).addChild(barrels);
  root.addChild(turret);
  barrels.setTranslation(pivot);
  // (the front 2% of the barrels' length is their mouths)
  muzzlesOf(points, { cols: 4, rows: 2, depth: 0.02 * extent(points, 2) }).forEach((at, i) => barrels.addChild(doc.createNode(`Muzzle_${i}`).setTranslation(at)));
  root.setExtras({ ...extras, pitchAt: pivot.map((x) => Math.round(x * 1e4) / 1e4), metres: `in metres, the house ${SPAN} m on its longer side: scripts/capital-house-metres.mjs (scale ${s.toFixed(4)})` });
  // normals, tangents and texture coordinates stored small again, as they were; positions stay in metres, so no node
  // carries a scale (KHR_mesh_quantization would put one on each mesh's node)
  await doc.transform(quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_0)$/, quantizeNormal: 8, quantizeTexcoord: 14 }));
  // (an integer normal or texture coordinate is valid glTF only with this extension declared and required)
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await io.write(path, doc);
  console.log(`${path}: scaled by ${s.toFixed(4)} into metres; pivot at ${pivot.map((x) => x.toFixed(2)).join(', ')}; eight muzzles named`);
}
if (bad) {
  console.error(`${bad} cut(s) not in metres with their muzzles named`);
  process.exit(1);
}
