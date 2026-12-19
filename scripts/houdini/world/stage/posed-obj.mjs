// A skinned .glb from the site, posed as it stands, written as a plain OBJ
// (positions and faces only). The site's figures keep their positions
// quantized and only take their shape through the skin, which Houdini's glTF
// importer cannot follow, so the skinning is done here. Used by person.py.
//   node scripts/houdini/world/stage/posed-obj.mjs <in.glb> <out.obj>
import { writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [, , src, dst] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);

// column-major 4x4, as glTF stores them
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const apply = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]);
const unnorm = (acc, v) => v; // getElement already returns normalized accessors as floats

const out = [];
const faces = [];
let base = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const skin = node.getSkin();
  const joints = skin ? skin.listJoints() : [];
  const ibm = skin && skin.getInverseBindMatrices();
  const jm = joints.map((j, i) => mul(j.getWorldMatrix(), ibm ? ibm.getElement(i, []) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
  const world = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute('POSITION');
    const J = prim.getAttribute('JOINTS_0');
    const W = prim.getAttribute('WEIGHTS_0');
    for (let i = 0; i < P.getCount(); i++) {
      const p = unnorm(P, P.getElement(i, []));
      let q;
      if (skin && J && W) {
        const js = J.getElement(i, []);
        const ws = unnorm(W, W.getElement(i, []));
        const sum = ws.reduce((a, b) => a + b, 0) || 1;
        q = [0, 0, 0];
        js.forEach((j, k) => {
          const r = apply(jm[j], p);
          for (let d = 0; d < 3; d++) q[d] += (ws[k] / sum) * r[d];
        });
      } else {
        q = apply(world, p);
      }
      out.push(`v ${q[0].toFixed(5)} ${q[1].toFixed(5)} ${q[2].toFixed(5)}`);
    }
    const idx = prim.getIndices();
    const n = idx ? idx.getCount() : P.getCount();
    for (let t = 0; t + 2 < n; t += 3) {
      const f = [0, 1, 2].map((k) => base + 1 + (idx ? idx.getScalar(t + k) : t + k));
      faces.push(`f ${f.join(' ')}`);
    }
    base += P.getCount();
  }
}
writeFileSync(dst, out.concat(faces).join('\n') + '\n');
console.log(`${dst}: ${base} points, ${faces.length} triangles`);
