// A ship model read in node, in the hull's own unit frame (nose +z, the ship
// 1 long, origin at the middle of its box: lib/combat/hulls.js), for the
// measures of its parts and its hit hull (scripts/ship-nodes.mjs,
// scripts/hull-fit.mjs).
//   readShip(file, { nose }) → { length (file units), mid (the box's middle, file units, turned), meshes: [{ name, mats, positions, indices }], positions, indices }
//     nose: the turn about y, in radians, that brings the model's nose to +z
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const mul = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

// each copy's matrix: the node's world times the copy's own translation, rotation and scale
function copiesOf(many, world) {
  const t = many.getAttribute('TRANSLATION'), r = many.getAttribute('ROTATION'), sc = many.getAttribute('SCALE');
  const n = (t ?? r ?? sc).getCount();
  const out = [];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = t ? t.getElement(i, []) : [0, 0, 0];
    const [qx, qy, qz, qw] = r ? r.getElement(i, []) : [0, 0, 0, 1];
    const [sx, sy, sz] = sc ? sc.getElement(i, []) : [1, 1, 1];
    const l = [
      (1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0,
      2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0,
      2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0,
      x, y, z, 1,
    ];
    const m = new Array(16).fill(0);
    for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) m[col * 4 + row] += world[k * 4 + row] * l[col * 4 + k];
    out.push(m);
  }
  return out;
}

export async function readShip(file, { nose = 0 } = {}) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  const c = Math.cos(nose), s = Math.sin(nose);
  const meshes = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = node.getWorldMatrix();
    // (a mesh drawn many times over, EXT_mesh_gpu_instancing: each copy's place)
    const many = node.getExtension('EXT_mesh_gpu_instancing');
    const copies = many ? copiesOf(many, world) : [world];
    for (const m of copies) for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue; // triangles only
      const pos = prim.getAttribute('POSITION');
      const positions = new Float64Array(pos.getCount() * 3);
      const v = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        const [x, y, z] = mul(m, v[0], v[1], v[2]);
        positions.set([x * c + z * s, y, -x * s + z * c], i * 3);
      }
      const idx = prim.getIndices();
      const indices = idx ? Uint32Array.from(idx.getArray()) : Uint32Array.from({ length: pos.getCount() }, (_, i) => i);
      meshes.push({ name: node.getName(), mat: prim.getMaterial()?.getName() ?? '', positions, indices });
    }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { positions: p } of meshes) for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); }
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const length = hi[2] - lo[2];
  for (const { positions: p } of meshes) for (let i = 0; i < p.length; i++) p[i] = (p[i] - mid[i % 3]) / length;
  const total = meshes.reduce((n, m) => n + m.positions.length, 0);
  const positions = new Float32Array(total);
  const indices = new Uint32Array(meshes.reduce((n, m) => n + m.indices.length, 0));
  let pv = 0, pi = 0;
  for (const m of meshes) {
    positions.set(m.positions, pv);
    for (let i = 0; i < m.indices.length; i++) indices[pi + i] = m.indices[i] + pv / 3;
    pv += m.positions.length;
    pi += m.indices.length;
  }
  return { length, mid, meshes, positions, indices };
}

// the pieces of a mesh that share no corner (corners welded within 1e-5 of the length): a barrel, a nozzle, a panel
export function piecesOf({ name, mat, positions: p, indices: idx }) {
  const n = p.length / 3;
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const weld = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(p[i * 3] * 1e5)},${Math.round(p[i * 3 + 1] * 1e5)},${Math.round(p[i * 3 + 2] * 1e5)}`;
    if (weld.has(key)) up[find(i)] = find(weld.get(key));
    else weld.set(key, i);
  }
  for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); up[find(idx[i + 1])] = a; up[find(idx[i + 2])] = find(a); }
  const out = new Map();
  for (let i = 0; i < idx.length; i++) {
    const r = find(idx[i - (i % 3)]);
    let o = out.get(r);
    if (!o) out.set(r, (o = { name, mat, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tris: 0 }));
    if (i % 3 === 0) o.tris++;
    for (let k = 0; k < 3; k++) { o.lo[k] = Math.min(o.lo[k], p[idx[i] * 3 + k]); o.hi[k] = Math.max(o.hi[k], p[idx[i] * 3 + k]); }
  }
  return [...out.values()];
}
