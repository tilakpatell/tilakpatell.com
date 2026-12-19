// The broken rock at the crag's foot: angular basalt and granite boulders in a dense apron ringing the cliff and
// the Black Lake's waterline, smaller scree between them, in three kinds (a chunk, a slab, a shard), each one
// instanced mesh and so one draw. A boulder is an icosphere (two steps of detail) pushed out unevenly and then
// cut by a few random planes, each cut a flat facet and a hard edge, its faces kept as the faces of its own
// triangles (non-indexed, each lit by its own normal): angular because the rock is, not because a flag says
// so. They wear the cliff's own colour and light (jaggedCliffNode.js, without its fracture cells), so they sit
// in the face they fell from, darkened at the waterline.
//
//   talusGeometry(kind, seed) → BufferGeometry, about 1 m across, flat-faced   (pure)
//   talusPlacements(land, { tier }) → [{ kind, x, y, z, yaw, tilt, size, squash }]   (pure, seeded)
//   createTalus({ land, house, tier }) → { group, count, dispose }

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { cameraViewMatrix, float, normalWorldGeometry, normalize, positionWorld, vec4 } from 'three/tsl';
import { onColor, onNormal } from '../../../lib/three/hookNodes';
import { rng } from '../../../lib/three/rockNodes';
import { createJaggedCliff } from './jaggedCliffNode';
import { LAKE } from './terrain';
import { REFLECTED } from './lake';

export const KINDS = ['chunk', 'slab', 'shard'];
const COUNT = { low: 450, mid: 1500, high: 3000, ultra: 4200 };
// the crag's oval, to ring (terrain.js's CRAG, a little wider: the apron spreads over the strand and the shallows)
const OVAL = { at: [-6, -46], rx: 168, rz: 132, turn: 0.12 };

export function talusGeometry(kind, seed = 1) {
  const rand = rng(seed * 7919 + KINDS.indexOf(kind) * 131);
  const base = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
  const stretch = kind === 'slab' ? [1.25, 0.42, 0.95] : kind === 'shard' ? [0.5, 1.3, 0.55] : [1, 0.78, 0.9];
  const cuts = Array.from({ length: kind === 'chunk' ? 7 : 5 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), d: 0.52 + rand() * 0.28 }));
  const lumps = Array.from({ length: 4 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), f: 1.4 + rand() * 2.2, ph: rand() * 6, a: 0.08 + rand() * 0.14 }));
  const pos = base.attributes.position;
  const seen = new Map(); // (a point shared by faces is moved once, so the faces stay joined)
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let out = seen.get(key);
    if (!out) {
      let r = 1;
      for (const l of lumps) r += l.a * Math.sin(v.dot(l.n) * l.f * 2 + l.ph);
      out = v.clone().multiplyScalar(r);
      for (const c of cuts) {
        const over = out.dot(c.n) - c.d;
        if (over > 0) out.addScaledVector(c.n, -over);
      }
      out.set(out.x * stretch[0], out.y * stretch[1], out.z * stretch[2]);
      seen.set(key, out);
    }
    pos.setXYZ(i, out.x, out.y, out.z);
  }
  base.deleteAttribute('uv');
  base.computeVertexNormals(); // (a non-indexed mesh: each triangle's own, the facets)
  base.computeBoundingSphere();
  return base;
}

export function talusPlacements(land, { tier = 'high' } = {}) {
  const want = COUNT[tier] ?? COUNT.high;
  const rand = rng(4242);
  const out = [];
  const c = Math.cos(OVAL.turn);
  const s = Math.sin(OVAL.turn);
  const cv = {};
  for (let tries = 0; out.length < want && tries < want * 60; tries++) {
    const x = OVAL.at[0] + (rand() * 2 - 1) * OVAL.rx * 1.05;
    const z = OVAL.at[1] + (rand() * 2 - 1) * OVAL.rz * 1.05;
    const u = (x - OVAL.at[0]) * c + (z - OVAL.at[1]) * s;
    const w = -(x - OVAL.at[0]) * s + (z - OVAL.at[1]) * c;
    const q = Math.hypot(u / OVAL.rx, w / OVAL.rz);
    if (q > 1.02) continue;
    const h = land.heightAt(x, z);
    // (the foot, the face and the strand: above the plateau's lip nothing; and none out in the deep water)
    if (h < LAKE - 0.5 || h > 30) continue;
    const slope = land.slopeAt(x, z, 2);
    land.coverAt(x, z, cv);
    const shore = land.shoreAt(x, z);
    const foot = Math.max(slope > 0.5 ? 1 : slope > 0.25 ? 0.55 : 0, shore < 18 && shore > -2.5 ? 0.45 : 0);
    if (foot === 0 || rand() > foot) continue;
    // the boathouse's ledge, and the walks to it: kept clear
    if (Math.hypot(x + 25, z - 54) < 15) continue;
    // sizes by a long tail: mostly knee to waist high, a few like cars
    const size = 0.35 + Math.pow(rand(), 2.6) * (slope > 0.5 ? 3.4 : 1.6) + (rand() < 0.03 ? 1.2 : 0);
    out.push({ kind: KINDS[Math.floor(rand() * 3)], x, y: h - size * 0.28, z, yaw: rand() * Math.PI * 2, tilt: [(rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9], size, squash: 0.65 + rand() * 0.5 });
  }
  return out;
}

export function createTalus({ land, house = null, tier = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts:talus';
  const placed = talusPlacements(land, { tier });
  const material = house ? house.material({ color: 0xffffff }) : new MeshLambertNodeMaterial({ color: 0xffffff });
  // (the cliff's own albedo and bump: the beds, the moss, the damp and the scree at the waterline)
  const crag = createJaggedCliff({ tier: 'low' });
  const mask = { mask: float(1), base: float(LAKE) };
  onColor(material, (d) => d.rgb.mul(crag.shade(positionWorld, normalize(normalWorldGeometry), mask).albedo).mul(1.15), 'talus:rock', {});
  onNormal(
    material,
    (normal) => {
      const n = normalize(normalWorldGeometry);
      return normalize(normal.add(cameraViewMatrix.mul(vec4(crag.shade(positionWorld, n, mask).normal.sub(n).mul(1.4), 0)).xyz));
    },
    'talus:relief',
    {},
  );
  const geometries = KINDS.map((k, i) => talusGeometry(k, i + 1));
  const meshes = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  KINDS.forEach((kind, i) => {
    const mine = placed.filter((it) => it.kind === kind);
    const mesh = new THREE.InstancedMesh(geometries[i], material, Math.max(1, mine.length));
    mesh.count = mine.length;
    mine.forEach((it, n) => {
      e.set(it.tilt[0], it.yaw, it.tilt[1]);
      q.setFromEuler(e);
      p.set(it.x, it.y, it.z);
      sc.set(it.size, it.size * it.squash, it.size * (0.85 + 0.3 * it.squash));
      mesh.setMatrixAt(n, m.compose(p, q, sc));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = `hogwarts:talus:${kind}`;
    mesh.castShadow = tier !== 'low';
    mesh.receiveShadow = true;
    mesh.layers.enable(REFLECTED);
    group.add(mesh);
    meshes.push(mesh);
  });
  return {
    group,
    count: placed.length,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const mesh of meshes) mesh.dispose();
      crag.dispose();
      material.dispose();
    },
  };
}
