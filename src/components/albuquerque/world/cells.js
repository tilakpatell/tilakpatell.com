// The desert's squares: what's scattered over hundreds of metres (its
// creosote and rocks, by the hundred) drawn as an instanced mesh a square
// rather than one for the whole desert, so three's culling leaves out the
// squares behind the camera and those outside the sun's shadow map (a mesh
// is culled whole, by a sphere round all of it: one over the desert is
// always drawn, its every instance, in the picture and in the shadow pass).
// The street trees stay one draw a part: most of the town is in view from
// over it, and their squares cost more draws than they saved triangles.
//
//   cellsOf(points, size) → Map<'i,j', indices>: each point's index in the
//   square of `size` metres it stands in, in the points' order
//   scatterOver(geo, mat, n, { rand, clear(x, z, pad), height(x, z), pad,
//     rMin, rMax, scale, tint, cell }) → [InstancedMesh]: up to n placed at
//     random in the ring from rMin to rMax where `clear` allows, each turned
//     and sized at random (and tinted between tint's two colours), one mesh
//     a square of `cell` metres, or one for all with no cell

import * as THREE from 'three';

export function cellsOf(points, size) {
  const cells = new Map();
  points.forEach((p, i) => {
    const key = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  });
  return cells;
}

export function scatterOver(geo, mat, n, { rand, clear, height, pad = 2, rMin = 0, rMax = 420, scale = [0.7, 1.4], tint, cell = 0 }) {
  const o = new THREE.Object3D();
  const placed = []; // { x, z, matrix, colour }
  for (let tries = 0; placed.length < n && tries < n * 30; tries++) {
    const a = rand() * Math.PI * 2;
    const r = rMin + Math.sqrt(rand()) * (rMax - rMin);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, pad)) continue;
    const s = scale[0] + rand() * (scale[1] - scale[0]);
    o.position.set(x, height(x, z), z);
    o.rotation.set(0, rand() * Math.PI * 2, 0);
    o.scale.setScalar(s);
    o.updateMatrix();
    placed.push({ x, z, matrix: o.matrix.clone(), colour: tint ? tint[0].clone().lerp(tint[1], rand()) : null });
  }
  const groups = cell ? [...cellsOf(placed, cell).values()] : [placed.map((_, i) => i)];
  return groups.map((idx) => {
    const inst = new THREE.InstancedMesh(geo, mat, idx.length);
    idx.forEach((from, i) => {
      inst.setMatrixAt(i, placed[from].matrix);
      if (placed[from].colour) inst.setColorAt(i, placed[from].colour);
    });
    inst.computeBoundingSphere();
    return inst;
  });
}
