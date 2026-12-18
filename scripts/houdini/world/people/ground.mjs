// A generated body set in the world's frame at its true size: upright, facing
// +Z, standing on y = 0 with its footprint's middle at x = z = 0, scaled so its
// `along` measures its row's `metres` (recipes/tatooine/people.json), and every
// node's transform applied into the mesh, so nothing is left on the root
// (docs/health/SCALE.md). Meshy's output comes about 1.9 m on its longest side
// and centred on its middle; Tripo's about 1 m, standing on y = 0, quantized,
// and turned as the picture's camera was. Quantized attributes are expanded
// first, so applying a transform cannot spoil the normals.
//
//   node scripts/houdini/world/people/ground.mjs <raw.glb> <out.glb> <name> [--yaw deg] [--flip]
//
//   along(m) → the axis grounded() measures for a row's `along` (pure)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, dequantize, flatten, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { pathToFileURL } from 'node:url';
import { grounded, dims } from '../../../lib/surface-model.mjs';
import { CAST } from './cast.mjs';
import { yawFor } from './heading.mjs';

export const along = (m) => ({ h: 'y', l: 'z', w: 'max' })[m.along];

// [x, z] of the vertices as they stand (at most about 20,000 of them), for the heading
function footprint(doc) {
  const pts = [];
  const v = [0, 0, 0];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const step = Math.max(1, Math.floor(pos.getCount() / 20000));
      for (let i = 0; i < pos.getCount(); i += step) {
        pos.getElement(i, v);
        pts.push([w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14]]);
      }
    }
  }
  return pts;
}

// yaw: degrees, as three.js turns (+X toward −Z); left out, the footprint's long
// axis decides (./heading.mjs); flip turns 180 more where the front came out behind
export async function ground(raw, out, name, { yaw, flip = false } = {}) {
  const m = CAST[name];
  if (!m) throw new Error(`no model ${name}`);
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(raw);
  await doc.transform(dequantize());
  const deg = (yaw ?? yawFor(footprint(doc), m.kind)) + (flip ? 180 : 0);
  await doc.transform(grounded({ metres: m.metres, along: along(m), yaw: (deg * Math.PI) / 180 }), flatten());
  for (const node of doc.getRoot().listNodes()) if (node.getMesh()) clearNodeTransform(node);
  await doc.transform(prune());
  await io.write(out, doc);
  return { size: dims(doc), yaw: deg };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [raw, out, name, ...rest] = process.argv.slice(2);
  const yaw = rest.includes('--yaw') ? Number(rest[rest.indexOf('--yaw') + 1]) : undefined;
  ground(raw, out, name, { yaw, flip: rest.includes('--flip') })
    .then(({ size, yaw: deg }) => console.log(`${out}: ${size.map((v) => v.toFixed(2)).join(' × ')} m, turned ${deg.toFixed(1)}°`))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
