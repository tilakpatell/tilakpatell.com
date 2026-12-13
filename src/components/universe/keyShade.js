// The key light in a world's shadow, for the scene (worldShadow.js's rules,
// eased and turned into colours): which bodies throw a shadow on the ship,
// how much of the key gets through to it this frame, and in what colour.
// The hand-made worlds are the map's solids (ship.js's SOLIDS, moved where
// the shared clock has them in place: worldsNow.js), the lights themselves
// left out; a generated system's planets and moons come in as they are built
// near you (the Expanse's bodies(), each solid with its air's sunset, a hex:
// expanse/scene/near.js). Each world's sunset is its air's, as a tint (its
// brightest channel 1: tintOf); a world with no air has none.
//
// createKeyShade({ solids, lights, airOf, generated }) → { update({ eye, star, dt, reduced }) → shade, now }
//   solids: the hand-made bodies ({ id, at, r }); lights: ids of what shines
//   (never a shadow on its own light); airOf(id) → a hand-made world's air
//   ({ sunset }) or null; generated() → the built generated bodies, each
//   with a `solid` ({ at, r, sunset? }) and `gone`
//   update: eye ([x, y, z], where the ship is), star ({ at, r }, the key's,
//   or null: no shadow), dt; under reduced motion it is where it is going
//   at once. shade: { gain, colour (a THREE.Color, linear), k, body }, one
//   object, eased: gain at up to RATE a second, so a penumbra crossed at
//   speed is a dusk, never a cut
// tintOf(hex) → linear [r, g, b], its brightest channel 1

import * as THREE from 'three';
import { WORLD_SHADOW, shadowAt, shadowLight } from './worldShadow';

export const RATE = 4; // (of the key's whole light, a second: across a world's penumbra in a quarter of one)

export const tintOf = (hex) => {
  const c = new THREE.Color(hex);
  const top = Math.max(c.r, c.g, c.b, 1e-3);
  return [c.r / top, c.g / top, c.b / top];
};

export function createKeyShade({ solids, lights, airOf = () => null, generated = () => [] }) {
  const lit = new Set(lights);
  // (the hand-made ones once: each holds its solid's own `at`, moved in place)
  const made = solids
    .filter((s) => s.r >= WORLD_SHADOW.least && !lit.has(s.id))
    .map((s) => {
      const air = airOf(s.id);
      return { id: s.id, at: s.at, r: s.r, sunset: air?.sunset ? tintOf(air.sunset) : null };
    });
  const bodies = [];
  const tints = new Map(); // (a generated world's sunset, hex to tint, once each)
  const tintFor = (s) => {
    if (typeof s !== 'string') return s ?? null;
    if (!tints.has(s)) tints.set(s, tintOf(s));
    return tints.get(s);
  };
  const want = { gain: 1, colour: [1, 1, 1] };
  const shade = { gain: 1, colour: new THREE.Color(1, 1, 1), k: 0, body: null };
  let first = true;
  return {
    now: shade,
    update({ eye, star, dt = 1 / 60, reduced = false }) {
      bodies.length = 0;
      for (const b of made) bodies.push(b);
      for (const g of generated()) if (!g.gone && g.solid) bodies.push(g.solid);
      const hit = star ? shadowAt({ eye, star, bodies }) : null;
      shade.k = hit?.k ?? 0;
      shade.body = hit?.body ?? null;
      shadowLight(shade.k, tintFor(shade.body?.sunset), want);
      const step = first || reduced ? Infinity : RATE * Math.max(0, dt);
      first = false;
      shade.gain += Math.max(-step, Math.min(step, want.gain - shade.gain));
      const c = shade.colour;
      c.r += Math.max(-step, Math.min(step, want.colour[0] - c.r));
      c.g += Math.max(-step, Math.min(step, want.colour[1] - c.g));
      c.b += Math.max(-step, Math.min(step, want.colour[2] - c.b));
      return shade;
    },
  };
}
