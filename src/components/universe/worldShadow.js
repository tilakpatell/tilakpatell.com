// A world between you and the star that lights you: its shadow on the ship.
// Elite's way (one star throws shadows, and its worlds eclipse it), with the
// map's own eclipse maths (eclipse.js's cover): how much of the star's disc
// the world's disc hides, seen from where you are, is how much of the key is
// gone. Flown into a world's night side, the ship goes into its shade, and
// the light comes back across the penumbra as you fly out. A world with air
// bends a little of the star's light round its limb into its shadow, the
// colour of its sunsets (its air's `sunset`): at totality the ship is lit by
// a ring of sunsets all round the world at once, red, and the rest of the
// way the star's own light outweighs it. Pure (no three.js), tested in Node;
// proved in proofs/Proofs/Shadow.lean. The scene dims and tints the key by it
// (scene.js's lights()); the worlds, lit by their own stars, are left as
// they were (lib/three/bodyLight.js's `fix`).
//
// WORLD_SHADOW: least, the smallest body that throws a shadow on the ship
//   (a world, a moon, a station; not a rock or a ship, whose balls are
//   rough stand-ins at that size); ring, the share of the star's light a
//   world's air bends into its shadow at totality
// shadowAt({ eye, star: { at, r }, bodies }) → { body, k } | null: the body
//   in front of the star that hides the most of it from `eye`, and how much
//   (0 … 1); bodies { at, r, sunset? }, too small or with `eye` inside them
//   left out. Allocation-free (one object, reused): it runs every frame
// shadowLight(k, sunset, out?) → { gain, colour }: the light still reaching
//   `eye` with `k` of the star hidden, as a share of the star's (gain, 0 … 1)
//   and the tint it takes (linear [r, g, b], each 0 … 1: white, toward the
//   air's sunset as the ring outweighs the star; `sunset` null for a world
//   with no air)

import { cover } from './eclipse';

export const WORLD_SHADOW = Object.freeze({ least: 2, ring: 0.06 });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const found = { body: null, k: 0 };

export function shadowAt({ eye, star, bodies, least = WORLD_SHADOW.least }) {
  const sx = star.at[0] - eye[0];
  const sy = star.at[1] - eye[1];
  const sz = star.at[2] - eye[2];
  const ds = Math.sqrt(sx * sx + sy * sy + sz * sz);
  if (ds <= star.r) return null; // (inside the star: nothing is in front of it)
  const as = Math.asin(star.r / ds);
  found.body = null;
  found.k = 0;
  for (const b of bodies) {
    if (!b || b.r < least) continue;
    const bx = b.at[0] - eye[0];
    const by = b.at[1] - eye[1];
    const bz = b.at[2] - eye[2];
    const db = Math.sqrt(bx * bx + by * by + bz * bz);
    // (beyond the star, inside the body, or not in front of you)
    if (db >= ds || db <= b.r) continue;
    const along = (bx * sx + by * sy + bz * sz) / ds;
    if (along <= 0) continue;
    const ab = Math.asin(b.r / db);
    const apart = Math.acos(clamp(along / db, -1, 1));
    if (apart >= as + ab) continue;
    const k = cover(as, ab, apart);
    if (k > found.k) {
      found.k = k;
      found.body = b;
    }
  }
  return found.body ? found : null;
}

export function shadowLight(k, sunset = null, out = { gain: 1, colour: [1, 1, 1] }) {
  const hid = clamp(k, 0, 1);
  const direct = 1 - hid;
  const ring = sunset ? WORLD_SHADOW.ring * hid : 0;
  out.gain = direct + ring;
  for (let i = 0; i < 3; i++) out.colour[i] = out.gain > 0 ? (direct + ring * clamp(sunset?.[i] ?? 1, 0, 1)) / out.gain : 1;
  return out;
}
