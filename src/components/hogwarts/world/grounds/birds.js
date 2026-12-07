// Birds over the grounds by day (lib/three/birds: a flock, two draws of
// wings): the owls wheeling round the Owlery’s top, swallows low over the
// Black Lake, rooks over the Forbidden Forest’s edge and a few small birds
// over the lawn. The grounds stood still under an empty sky, where the
// Road’s stages have had their flocks. They thin out as the sun goes down
// and in hard rain (at night the owls are heard instead, ambience.js), over
// seconds, never all at once.
//
//   createGroundBirds({ ground }) → { meshes, update(dt, { day, rain }), dispose() }
//     ground(x, z): the land’s height there (terrain.js’s heightAt)
//   FLOCKS: each flock’s middle [x, z], its height over the ground there (or the water), and its birds
//   presence(day, rain) → how much of the flocks is out, 0 to 1 (pure)

import { createBirds } from '../../../../lib/three/birds';
import { LAKE } from '../terrain';

export const FLOCKS = [
  // (round the tower’s upper windows, the tower standing 27 metres on its hill)
  { id: 'owls', at: [-30, -268], over: 24, count: 6, radius: 15, size: 0.8, colour: 0x5a4936, speed: 5.5, seed: 31 },
  { id: 'swallows', at: [-40, 170], over: 6, water: true, count: 12, radius: 55, size: 0.28, colour: 0x20242b, speed: 12, seed: 32 },
  { id: 'rooks', at: [-390, -320], over: 40, count: 11, radius: 46, size: 0.55, colour: 0x151414, speed: 8, seed: 33 },
  { id: 'lawn', at: [205, -60], over: 22, count: 7, radius: 36, size: 0.34, colour: 0x2a2622, speed: 10, seed: 34 },
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// day: the sun’s height (rules/clock.js’s light().sun.el); rain: how hard it falls, 0 to 1
export const presence = (day, rain = 0) => smooth(-0.08, 0.06, day) * (1 - smooth(0.45, 0.8, rain));

export function createGroundBirds({ ground }) {
  const flocks = FLOCKS.map((f) => {
    const y = (f.water ? Math.max(LAKE, ground(f.at[0], f.at[1])) : ground(f.at[0], f.at[1])) + f.over;
    return createBirds({ at: [f.at[0], y, f.at[1]], count: f.count, radius: f.radius, size: f.size, colour: f.colour, speed: f.speed, seed: f.seed, name: `hogwarts:birds:${f.id}` });
  });
  const materials = new Set();
  for (const f of flocks) f.mesh.traverse((o) => o.material && materials.add(o.material));
  // (faded rather than shown and hidden: one material each, always blended, so no shader is built at dusk; and
  // drawn in one pass, where three draws a blended two-sided thing twice, its back then its front: a wing is flat)
  for (const m of materials) {
    m.transparent = true;
    m.depthWrite = false;
    m.forceSinglePass = true;
  }
  let out = -1;
  const set = (k) => {
    out = k;
    for (const m of materials) m.opacity = k;
    for (const f of flocks) f.mesh.visible = k > 0.01;
  };
  return {
    meshes: flocks.map((f) => f.mesh),
    update(dt, { day = 1, rain = 0 } = {}) {
      const want = presence(day, rain);
      set(out < 0 ? want : out + (want - out) * (1 - Math.exp(-dt * 0.6)));
      if (out > 0.01) for (const f of flocks) f.update(dt);
    },
    dispose() {
      for (const f of flocks) {
        f.mesh.removeFromParent();
        f.dispose();
      }
    },
  };
}
