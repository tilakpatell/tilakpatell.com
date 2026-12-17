// A capital ship's model as one list of triangles, for a ray to meet: every mesh of its file through its node's
// transform, turned bow to −z by the galaxy's table's nose (galaxy/models.js's MODELS) and, with `fit`, carried into
// the fight's frame (bow −z, one long, its box's middle at the origin) as galaxy/capitalFoes.js's loadFoe fits it.
// Shared by scripts/capital-kit-mounts.mjs and scripts/capital-gun-places.mjs.
//
//   trianglesOf(kind, nose, { file?, fit = true }) → { V: [[x, y, z]], T: [[i, j, k]] }
//     file: under the repository's root (public/models/galaxy/<kind>.glb unless named); fit: false keeps the file's
//     own units and origin (only the turn by nose + π is made); instances: true draws each copy an
//     EXT_mesh_gpu_instancing node places (a hull's turret drums are copies), false only the node's own mesh
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

export async function trianglesOf(kind, nose, { file = `public/models/galaxy/${kind}.glb`, fit = true, instances = false } = {}) {
  const doc = await io.read(new URL(`../../${file}`, import.meta.url).pathname);
  // the file's bow to +z by the table's nose, then about to −z: a turn of nose + π about y
  const a = nose + Math.PI, c = Math.cos(a), s = Math.sin(a);
  const V = [], T = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const W = node.getWorldMatrix();
    // (with `instances`, each copy an EXT_mesh_gpu_instancing node draws, as the world times its own placing)
    const copies = instances ? placings(node).map((P) => mul(W, P)) : [W];
    for (const M of copies) for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const base = V.length;
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        const wx = M[0] * x + M[4] * y + M[8] * z + M[12], wy = M[1] * x + M[5] * y + M[9] * z + M[13], wz = M[2] * x + M[6] * y + M[10] * z + M[14];
        V.push([c * wx + s * wz, wy, -s * wx + c * wz]);
      }
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      for (let i = 0; i + 2 < n; i += 3) T.push([base + (idx ? idx.getScalar(i) : i), base + (idx ? idx.getScalar(i + 1) : i + 1), base + (idx ? idx.getScalar(i + 2) : i + 2)]);
    }
  }
  if (!fit) return { V, T };
  // into the fight's frame: centred on the box's middle, one long
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of V) for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], p[k]), hi[k] = Math.max(hi[k], p[k]);
  const mid = lo.map((v, k) => (v + hi[k]) / 2), L = Math.max(1e-9, hi[2] - lo[2]);
  return { V: V.map((p) => p.map((v, k) => (v - mid[k]) / L)), T };
}

// a 4 × 4 matrix, column-major as glTF keeps them, from a translation, a rotation (x, y, z, w) and a scale
function compose([tx, ty, tz], [x, y, z, w], [sx, sy, sz]) {
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => {
  const col = Math.floor(i / 4), row = i % 4;
  return a[row] * b[col * 4] + a[4 + row] * b[col * 4 + 1] + a[8 + row] * b[col * 4 + 2] + a[12 + row] * b[col * 4 + 3];
});
// every placing of a node's mesh: its instances' where it has them, else the one placing of its own
function placings(node) {
  const inst = node.getExtension('EXT_mesh_gpu_instancing');
  if (!inst) return [[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]];
  const t = inst.getAttribute('TRANSLATION'), r = inst.getAttribute('ROTATION'), sc = inst.getAttribute('SCALE');
  const n = (t ?? r ?? sc).getCount();
  return Array.from({ length: n }, (_, i) => compose(t ? t.getElement(i, []) : [0, 0, 0], r ? r.getElement(i, []) : [0, 0, 0, 1], sc ? sc.getElement(i, []) : [1, 1, 1]));
}
