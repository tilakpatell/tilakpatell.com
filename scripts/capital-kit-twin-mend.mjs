// The gun kit's heavy twin (public/models/gen3d/gun-kit-heavy-twin*.glb, the site's own design) mended: its
// left barrel came about a fifth shorter than its right (its muzzles 0.66 and 0.85 of the file's units forward).
// In every cut, the right barrel's triangles are mirrored over the left's across the plane between the two
// muzzles (./capital/mirrorBarrels.mjs, tested), and `Muzzle_0` is put at `Muzzle_1`'s mirror, so both mouths
// stand at one depth. Nothing else in the file changes: its maps, its other parts and its nodes are as they were.
//
//   node scripts/capital-kit-twin-mend.mjs [--check]
//     --check: write nothing; fail when any cut's two muzzles stand at different depths
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { mirrorBarrels, mirrorPoint } from './capital/mirrorBarrels.mjs';

const CUTS = ['', '.lo', '.hq', '.ultra'];
const check = process.argv.includes('--check');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const ATTR = { POSITION: 'position', NORMAL: 'normal', TANGENT: 'tangent' };

let bad = 0;
for (const cut of CUTS) {
  const path = `public/models/gen3d/gun-kit-heavy-twin${cut}.glb`;
  const doc = await io.read(path);
  const nodes = doc.getRoot().listNodes();
  const byName = (n) => nodes.find((x) => x.getName() === n);
  const [m0, m1] = [byName('Muzzle_0'), byName('Muzzle_1')];
  const z = [m0.getTranslation()[2], m1.getTranslation()[2]];
  console.log(`${path}: muzzles at z ${z.map((v) => v.toFixed(4)).join(' and ')}`);
  if (check) {
    if (Math.abs(z[0] - z[1]) > 1e-4) bad++;
    continue;
  }
  if (Math.abs(z[0] - z[1]) <= 1e-4) continue; // (mended already)
  // the longer barrel is the one whose muzzle stands further forward (−z); its side is kept
  const long = z[1] < z[0] ? m1 : m0;
  const short = long === m1 ? m0 : m1;
  const x0 = (m0.getTranslation()[0] + m1.getTranslation()[0]) / 2;
  const keep = Math.sign(long.getTranslation()[0] - x0);
  const mesh = byName('Barrels_mesh');
  const t = mesh.getTranslation(), r = mesh.getRotation(), s = mesh.getScale();
  if (t.some((v) => v !== 0) || r[3] !== 1 || s.some((v) => v !== 1)) throw new Error(`${path}: Barrels_mesh is not in the barrels' own frame`);
  for (const prim of mesh.getMesh().listPrimitives()) {
    const src = { index: prim.getIndices().getArray() };
    const accessors = {};
    for (const semantic of prim.listSemantics()) {
      const a = prim.getAttribute(semantic);
      const name = ATTR[semantic] ?? semantic;
      src[name] = a.getArray();
      accessors[name] = a;
    }
    const out = mirrorBarrels(src, { x0, keep });
    for (const [name, a] of Object.entries(accessors)) a.setArray(out[name]);
    prim.getIndices().setArray(out.index);
  }
  short.setTranslation(mirrorPoint(long.getTranslation(), x0));
  await io.write(path, doc);
  console.log(`  mended: the ${keep > 0 ? 'right' : 'left'} barrel mirrored across x = ${x0.toFixed(4)}`);
}
if (bad) {
  console.error(`${bad} cut(s) with their muzzles at two depths`);
  process.exit(1);
}
