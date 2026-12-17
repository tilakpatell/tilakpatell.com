// A model's size as its file holds it, read from the GLB's JSON chunk alone: every POSITION accessor's min and max
// (which glTF requires) through its node's world transform. Nothing of the binary buffer is read, so the whole of
// public/ is measured in seconds. Pure but for `readGltf`, which reads only a file's head and its JSON.
//
//   gltfOfGlb(buffer) → the glTF JSON of a GLB
//   readGltf(path) → the same, reading no more of the file than the JSON chunk
//   boundsOf(gltf) → { min, max, size: [x, y, z], skinned } in the file's own units, or null when it holds no mesh
//
// A skinned part is measured at its mesh node, which for the usual export (an armature that scales centimetres to
// metres, the mesh under it) is where its bind pose stands; `skinned` says the figure is that.

import { openSync, readSync, closeSync } from 'node:fs';

const HEAD = 20;

export function gltfOfGlb(buffer) {
  if (buffer.length < HEAD || buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.toString('ascii', 16, 20) !== 'JSON') {
    throw new Error('not a GLB with a JSON chunk first');
  }
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.toString('utf8', HEAD, HEAD + length));
}

export function readGltf(path) {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(HEAD);
    readSync(fd, head, 0, HEAD, 0);
    if (head.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a GLB with a JSON chunk first');
    const length = head.readUInt32LE(12);
    const all = Buffer.alloc(HEAD + length);
    head.copy(all);
    readSync(fd, all, HEAD, length, HEAD);
    return gltfOfGlb(all);
  } finally {
    closeSync(fd);
  }
}

// (4×4, column-major as glTF keeps them)
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const trs = ({ translation: [tx, ty, tz] = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: [sx, sy, sz] = [1, 1, 1] }) => [
  (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
  2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
  2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
  tx, ty, tz, 1,
];
const local = (node) => node.matrix ?? trs(node);
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);

// what a normalized integer accessor means on the GPU
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const real = (acc, v) => (acc.normalized && NORM[acc.componentType] ? Math.max(v / NORM[acc.componentType], -1) : v);

function roots(gltf) {
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  if (scene) return scene.nodes ?? [];
  const child = new Set((gltf.nodes ?? []).flatMap((n) => n.children ?? []));
  return (gltf.nodes ?? []).map((_, i) => i).filter((i) => !child.has(i));
}

export function boundsOf(gltf) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let skinned = false;
  let any = false;
  const walk = (i, parent, depth) => {
    const node = gltf.nodes?.[i];
    if (!node || depth > 64) return;
    const world = mul(parent, local(node));
    const mesh = node.mesh !== undefined ? gltf.meshes?.[node.mesh] : null;
    if (mesh) {
      if (node.skin !== undefined) skinned = true;
      for (const prim of mesh.primitives ?? []) {
        const acc = gltf.accessors?.[prim.attributes?.POSITION];
        if (!acc?.min || !acc?.max) continue;
        const lo = acc.min.map((v) => real(acc, v));
        const hi = acc.max.map((v) => real(acc, v));
        for (let c = 0; c < 8; c++) {
          const p = apply(world, [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]]);
          for (let r = 0; r < 3; r++) {
            min[r] = Math.min(min[r], p[r]);
            max[r] = Math.max(max[r], p[r]);
          }
          any = true;
        }
      }
    }
    for (const c of node.children ?? []) walk(c, world, depth + 1);
  };
  for (const r of roots(gltf)) walk(r, IDENTITY, 0);
  if (!any) return null;
  return { min, max, size: [0, 1, 2].map((r) => max[r] - min[r]), skinned };
}
