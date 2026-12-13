// A home station's occlusion, as stationAO.worker.js bakes it for
// stationFinish.js's bakeStationAO. Pure: typed arrays, no three, so the
// worker carries only lib/three/light/aoBake.js.
//
//   aoPoints(positions, normals, q) → { points, normals, of }: the corners welded
//     where they share a place (on a grid of q) and a normal, so each is baked
//     once (`of`: each corner's welded index)
//   stationAO(meshes, { rays, reach }) → each mesh's occlusion, a value a corner
//     (0 open, 1 shut), every mesh's triangles occluding every other's

import { bakeOcclusion, buildBVH } from '../../lib/three/light/aoBake.js';

// corners welded by place and normal, on a grid of `q` units
export function aoPoints(positions, normals, q = 1e-4) {
  const n = positions.length / 3;
  const of = new Uint32Array(n);
  const seen = new Map();
  const pts = [];
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((j) => Math.round(positions[i * 3 + j] / q)).join(',') + '|' + [0, 1, 2].map((j) => Math.round(normals[i * 3 + j] * 20)).join(',');
    let w = seen.get(k);
    if (w === undefined) {
      w = pts.length / 3;
      seen.set(k, w);
      pts.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      nrm.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
    }
    of[i] = w;
  }
  return { points: Float32Array.from(pts), normals: Float32Array.from(nrm), of };
}

// meshes: [{ positions, normals, index? }] in one frame; → each mesh's occlusion, a value a corner
export function stationAO(meshes, { rays = 16, reach }) {
  let count = 0;
  for (const m of meshes) count += m.index ? m.index.length : m.positions.length / 3;
  const tris = new Float32Array(count * 3);
  let o = 0;
  for (const m of meshes) {
    const k = m.index ? m.index.length : m.positions.length / 3;
    for (let i = 0; i < k; i++) {
      const v = m.index ? m.index[i] : i;
      tris[o++] = m.positions[v * 3];
      tris[o++] = m.positions[v * 3 + 1];
      tris[o++] = m.positions[v * 3 + 2];
    }
  }
  const bvh = buildBVH(tris);
  return meshes.map((m) => {
    const w = aoPoints(m.positions, m.normals, reach * 1e-3);
    const shut = bakeOcclusion({ tris, bvh, points: w.points, normals: w.normals, rays, reach });
    const out = new Float32Array(m.positions.length / 3);
    for (let i = 0; i < out.length; i++) out[i] = shut[w.of[i]];
    return out;
  });
}
