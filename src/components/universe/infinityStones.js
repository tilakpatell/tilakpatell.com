// The six Infinity Stones in a ring round Marvel's Earth-616 (planets.js's
// marvel), cut as they're set in the gauntlet and lit from within: Space,
// Mind, Reality, Power, Time, Soul. A fifth of the world's radius across
// each (0.13 till the owner's “infinity stones and stuff are larger”,
// 2026-12-08), some sixty ship lengths, and from mid up Meshy's cut stone in
// place of the one built here (meshyProps.js's gem), lit by the same glow.
//
// Each is solid, met and not flown through: a ball as wide as the stone's
// girdle, where the ring has it, out of the ship's way where it parks (1.9 of
// the world's radii) and over the air (1.2) by its edge. buildPlanet hands
// them out (its `solids`), and orbitSolids gives the scene's step those of
// the worlds near the ship.
//
// infinityStones(p, { r, tier, id }) → puts the ring on the planet being
//   built (its group, a tick that turns them) and sets `p.solids(t, out)`:
//   the balls at t, in the world's axes, pushed onto `out`

import * as THREE from 'three';
import { paint } from './kit';
import { glowingGems } from './props';
import { upgrade } from './meshyProps';

export const STONES = ['#3d7bff', '#ffd23d', '#ff2e2e', '#a34dff', '#3dff8a', '#ff8a3d'];
export const STONE = 0.2; // a stone across, of the world's radius (the built gem is a unit across its girdle)
export const RING = 1.3; // the ring's radius, of the world's
const TURN = 0.3; // the ring goes round at this many radians a second: once in 21 s
const TILT = [0.3, 0, -0.18];

// a soft round glow, tinted per stone
const halo = () =>
  paint(
    (g, w, h) => {
      const k = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      k.addColorStop(0, 'rgba(255,255,255,0.9)');
      k.addColorStop(0.25, 'rgba(255,255,255,0.35)');
      k.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = k;
      g.fillRect(0, 0, w, h);
    },
    64,
    64,
  );

export function infinityStones(p, { r, tier, id = 'marvel' }) {
  const size = r * STONE;
  const out = r * RING;
  // (where stone i is at t, in the ring's axes)
  const round = (i, t, v) => {
    const a = t * TURN + (i / STONES.length) * Math.PI * 2;
    return v.set(Math.cos(a) * out, 0, Math.sin(a) * out);
  };
  const stones = glowingGems(STONES, size);
  upgrade(stones, 'gem', { tier, adopt: true, free: true });
  const ring = new THREE.Group();
  ring.rotation.set(...TILT);
  ring.add(stones);
  p.group.add(ring);
  // and each one's glow round it
  const map = halo();
  const glows = STONES.map((hex) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    sp.scale.setScalar(size * 2.3);
    ring.add(sp);
    return sp;
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3(1, 1, 1);
  const at = new THREE.Vector3();
  p.tick.push((t) => {
    for (let i = 0; i < STONES.length; i++) {
      round(i, t, at);
      q.setFromEuler(e.set(t * 0.8 + i, t * 0.5, 0));
      stones.setMatrixAt(i, m.compose(at, q, s));
      glows[i].position.copy(at);
    }
    stones.instanceMatrix.needsUpdate = true;
  });
  const where = new THREE.Vector3();
  p.solids = (t, list) => {
    for (let i = 0; i < STONES.length; i++) {
      round(i, t, where).applyQuaternion(ring.quaternion);
      list.push({ id: `stone:${id}:${i}`, at: [where.x, where.y, where.z], r: size / 2, reach: size });
    }
  };
  return ring;
}
