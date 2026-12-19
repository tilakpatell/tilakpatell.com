// A system's belt, drawn (gen/belts.js says where, how wide and of what): a
// thin band of dust in its own colour round the star, which is what reads
// from across the system, and its rocks, which are what a ship flies among.
// The dust is a ring's own material, thinner and all but unbanded, soft at its
// edges and clumped along the way round (ringLook.js's uDim and uBand), so it
// adds no program; the rocks are one instanced draw on the site's one rock
// material, in the belt's two tones. The rocks are a pixel or less from far
// off, so they are drawn only when the camera is within ROCKS of the belt: a
// system seen whole costs one draw for its belt, a belt flown into two.
//
// The whole belt turns as one on the orbits' clock, at its middle's rate.
//
// BELT_ROCKS: { [tier]: count }; ROCKS_NEAR: how near the belt the camera is before its rocks are drawn
// rocksOf(belt, count) → [{ at: [x, y, z], size, turn: [a, b, c], tone: 0 | 1 }] (pure: where each rock is
//   in the belt's own frame, its plane x-z)
// createBelt(belt, { tier }) → { group, update(t, cam: [x, y, z] in the group's parent's space), tris, dispose() }

import * as THREE from 'three';
import { rock, rockMaterial, rng } from '../../../lib/three/rock';
import { smoothRock } from '../../../lib/three/stone';
import { turnAt } from '../gen/orbits';
import { createRingMaterial } from './ringLook';
import { upgradeInstancedRocks } from '../../../astra/planets/asteroidArchetypes';

export const BELT_ROCKS = Object.freeze({ low: 90, mid: 220, high: 360, ultra: 360 });
export const ROCKS_NEAR = 900;
const SIZE = [1.2, 5.5];
const TAU = 2 * Math.PI;

export function rocksOf(belt, count) {
  const r = rng(belt.seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = r() * TAU;
    // (thicker towards the belt's middle, thinning to its edges, and most of it small)
    const d = belt.inner + (belt.outer - belt.inner) * (r() + r()) * 0.5;
    const y = (r() + r() - 1) * belt.thick;
    const k = r();
    out.push({ at: [Math.cos(a) * d, y, Math.sin(a) * d], size: SIZE[0] + (SIZE[1] - SIZE[0]) * k * k, turn: [r() * TAU, r() * TAU, r() * TAU], tone: r() < 0.5 ? 0 : 1 });
  }
  return out;
}

let stone = null; // (one lump every belt's rocks share, never disposed)
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();

export function createBelt(belt, { tier = 'mid' } = {}) {
  const group = new THREE.Group();
  group.name = 'belt';
  // the dust: a ring's bands, thin; its star is at its middle, so nothing shadows it (a radius of
  // next to nothing) and it has no way towards a star to brighten along
  const dustGeo = new THREE.RingGeometry(belt.inner, belt.outer, 128, 1);
  const dustMat = createRingMaterial({ colours: belt.colours, inner: belt.inner, outer: belt.outer, radius: 0.001, seed: (belt.seed % 1048576) / 1048576, dim: 0.2 + 0.4 * belt.dust, band: 0.15 });
  dustMat.uniforms.uSun.value.set(0, 0, 0);
  const dust = new THREE.Mesh(dustGeo, dustMat);
  dust.name = 'belt-dust';
  dust.rotation.x = -Math.PI / 2;
  group.add(dust);
  const count = BELT_ROCKS[tier] ?? BELT_ROCKS.mid;
  stone ??= smoothRock(rock(7));
  stone.userData.shared = true;
  const rockMat = rockMaterial({ tier });
  rockMat.flatShading = false;
  const rocks = new THREE.InstancedMesh(stone, rockMat, count);
  rocks.name = 'belt-rocks';
  const tones = belt.colours.map((c) => new THREE.Color(c));
  rocksOf(belt, count).forEach((p, i) => {
    q.setFromEuler(e3.set(p.turn[0], p.turn[1], p.turn[2]));
    rocks.setMatrixAt(i, m4.compose(v3.set(p.at[0], p.at[1], p.at[2]), q, s3.set(p.size, p.size * 0.8, p.size)));
    rocks.setColorAt(i, tones[p.tone]);
  });
  rocks.instanceMatrix.needsUpdate = true;
  rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere(); // (out to the belt's edge: worked out once, the instances never move in the group)
  group.add(rocks);
  let gone = false;
  upgradeInstancedRocks([{ mesh: rocks, variant: Math.abs(belt.seed | 0), coarse: tier === 'low' }], { isDisposed: () => gone });
  let ready = false; // (shown as made till the system is readied, so its program is made then: near.js)
  return {
    group,
    tris: count * (stone.index ? stone.index.count : stone.attributes.position.count) / 3 + 256,
    readied() {
      ready = true;
    },
    update(t, cam) {
      group.rotation.y = turnAt(belt.revs, t); // (anticlockwise from above, as its planets go)
      if (!ready) return;
      // how far the camera is from the belt itself: from its band in its plane, and above or below it
      const dx = cam[0] - group.position.x;
      const dy = cam[1] - group.position.y;
      const dz = cam[2] - group.position.z;
      const out = Math.hypot(dx, dz);
      const off = Math.max(0, belt.inner - out, out - belt.outer);
      rocks.visible = Math.hypot(off, dy) <= ROCKS_NEAR;
    },
    dispose() {
      gone = true;
      dustGeo.dispose();
      dustMat.dispose();
      rockMat.dispose();
      if (rocks.geometry && !rocks.geometry.userData?.shared) rocks.geometry.dispose();
      rocks.dispose();
      group.removeFromParent();
    },
  };
}
