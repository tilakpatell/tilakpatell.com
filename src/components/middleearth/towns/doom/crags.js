// Gorgoroth's broken ground: angular basalt crags (columnar, ridged, welded
// with smooth normals, never flat-shaded) with a talus apron of scree
// boulders round each foot, all instanced (three meshes), in the shared
// jagged-rock + magma-crack material.
//
//   cragGeometry(seed) → BufferGeometry, a crag about 1 m wide and 1.7 m tall at the origin's ground
//   addCrags(world, { groundHeight, centre, size | region {x0,x1,z0,z1}, keepOut, many, seed, material, big (m), clusters }) → the instanced meshes (also added to world)

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { applyJaggedRock, displaceJagged, rockHeight } from '../../nodes/fx/jaggedRockNode';
import { applyMagmaCracks } from '../../nodes/fx/magmaNode';

export function cragGeometry(seed, { tall = 1.7, detail = 3 } = {}) {
  const base = new THREE.IcosahedronGeometry(0.5, detail);
  return displaceJagged(base, (v) => {
    const d = v.clone().normalize();
    // columnar: stretched up, tapering to a broken top, ridged facets all over
    const k = 1 + 0.9 * rockHeight(d.x * 3, d.y * 3, d.z * 3, { scale: 1, seed, octaves: 3, sharp: 2 });
    const top = Math.max(0, d.y);
    v.set(d.x * 0.5 * k * (1 - top * 0.45), d.y * 0.5 * tall * (0.8 + top * 0.5) * k + (d.y > 0 ? 0.25 * tall : 0), d.z * 0.5 * k * (1 - top * 0.45));
    v.y += (rockHeight(v.x * 5, 0, v.z * 5, { scale: 1, seed: seed + 5, octaves: 2 }) - 0.3) * 0.5 * top;
  });
}

let mat = null;
export function cragMaterial() {
  if (mat) return mat;
  const m = new MeshStandardNodeMaterial({ color: 0x151110, roughness: 0.92, metalness: 0 });
  applyJaggedRock(m, { palette: 'basalt', scale: 1.1, slopeLo: -1, slopeHi: 0.01, strata: 1.1, relief: 1.2, soot: 0.85 });
  mat = applyMagmaCracks(m, { scale: 1.6, gain: 0.8 });
  return mat;
}

const hash = (s) => {
  let a = s | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export function addCrags(world, { groundHeight, centre = { x: 0, z: 0 }, size = 100, region = null, keepOut = () => false, many = 1, seed = 41, material = null, big = 12, clusters = 110 }) {
  const rand = hash(seed);
  const geos = [1, 2, 3].map((i) => cragGeometry(i * 3));
  const lists = [[], [], []];
  const count = Math.round(clusters * many);
  for (let c = 0; c < count; c++) {
    const cx = region ? region.x0 + rand() * (region.x1 - region.x0) : centre.x + (rand() - 0.5) * size * 0.97;
    const cz = region ? region.z0 + rand() * (region.z1 - region.z0) : centre.z + (rand() - 0.5) * size * 0.97;
    if (keepOut(cx, cz)) continue;
    const S = big * 0.2 + rand() * rand() * big;
    const put = (x, z, s, tall, i) => lists[i].push({ x, z, y: groundHeight(x, z) - 0.15 * s, s, tall, turn: rand() * 6.283, lean: (rand() - 0.5) * 0.3 });
    put(cx, cz, S, 0.9 + rand() * 1.1, c % 3);
    // a few lesser spires beside it, and the apron of fallen scree
    for (let k = 0; k < 2 + ((rand() * 3) | 0); k++) put(cx + (rand() - 0.5) * S * 1.4, cz + (rand() - 0.5) * S * 1.4, S * (0.35 + rand() * 0.3), 0.8 + rand(), (c + k + 1) % 3);
    const scree = 8 + ((rand() * 10) | 0);
    for (let k = 0; k < scree; k++) {
      const a = rand() * 6.283;
      const d = S * (0.7 + rand() * 1.9);
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (!keepOut(x, z)) put(x, z, 0.35 + rand() * rand() * S * 0.18, 0.45 + rand() * 0.5, (k + c) % 3);
    }
  }
  const m = material ?? cragMaterial();
  const dummy = new THREE.Object3D();
  return lists.map((list, i) => {
    const mesh = new THREE.InstancedMesh(geos[i], m, Math.max(1, list.length));
    mesh.count = list.length;
    list.forEach((o, j) => {
      dummy.position.set(o.x, o.y, o.z);
      dummy.rotation.set(o.lean, o.turn, -o.lean * 0.6);
      dummy.scale.set(o.s, o.s * o.tall, o.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(j, dummy.matrix);
    });
    mesh.name = 'basaltCrags';
    mesh.frustumCulled = false;
    world.add(mesh);
    return mesh;
  });
}
