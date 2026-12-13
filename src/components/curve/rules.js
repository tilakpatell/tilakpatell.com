// The Curve's wall, as rules: how near it the ship is (its glow and its
// ripples), the flare where the ship meets it, and the turn back. Pure, so
// it's tested; its maths is proved in proofs/Proofs/Curve.lean.
//
// smooth(k): k² (3 − 2k), held to [0, 1] (GLSL's smoothstep on 0…1)
// nearness(dist, edge, reach) → 0 … 1: nothing further than `reach` in from
//   the wall, all of it at the wall, never falling as the ship closes
// flare(age, time) → 1 … 0: whole as the ship meets the wall, gone by `time`
// keepInside(ship, edge) → { ship, hit }: a ship past the wall put back just
//   inside it, nose round toward the middle, at half its speed; `hit` the
//   point on the wall where it met it, or null

import { headingTo } from '../universe/ship';
import { CURVE_EDGE } from './places';

export const REACH = 1500; // how far in from the wall it starts to show the ship it's there
export const FLARE = 1.6; // seconds a flare takes to go
const INSIDE = 2; // how far inside the wall a ship turned back is left
const TIP = 1.2; // the most the nose is pitched, turned back (radians: short of straight up)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (k) => {
  const c = clamp(k, 0, 1);
  return c * c * (3 - 2 * c);
};
export const nearness = (dist, edge = CURVE_EDGE, reach = REACH) => smooth((dist - (edge - reach)) / reach);
export const flare = (age, time = FLARE) => 1 - smooth(age / time);

export function keepInside(ship, edge = CURVE_EDGE) {
  const d = Math.hypot(ship.x, ship.y, ship.z);
  if (d <= edge - INSIDE) return { ship, hit: null };
  const ux = ship.x / d;
  const uy = ship.y / d;
  const uz = ship.z / d;
  const r = edge - INSIDE;
  const flat = Math.hypot(ux, uz);
  return {
    ship: {
      ...ship,
      x: ux * r,
      y: uy * r,
      z: uz * r,
      // (round toward the middle: level by its heading, up or down by its pitch)
      heading: flat > 1e-6 ? headingTo(-ux, -uz) : ship.heading,
      pitch: clamp(Math.atan2(-uy, flat), -TIP, TIP),
      bank: 0,
      speed: ship.speed * 0.5,
      vy: 0,
    },
    hit: [ux * edge, uy * edge, uz * edge],
  };
}
