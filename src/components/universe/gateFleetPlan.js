// The fleet that keeps the hyperspace gate, as numbers (gateFleet.js draws
// it; tested in Node). Everything is in gate radii, in the gate's own frame:
// +y its front (toward home, where visitors come from), +z up, +x across.
//
// Star Destroyers hold station round the mouth, clear of where a visitor is
// taken through; and now and then one drops out of hyperspace: out of the
// mouth drawn long, short again in a breath, off down its lane at a
// cruise, and then away to lightspeed.
//
// STATIONS: the ships on station. LANES: the ways out of the mouth. SPAT:
// the way out of the one a surge of the gate's spits (portalShow.js's
// SHOWS.gate), as the surge ends and the mouth flares.
// headingOf(yaw) → the way a station ship points. clearOf(station) → how
// near the gate's middle any of it comes. arrivalAt(lane, t) → where the
// lane's ship is at that moment, or null when it has gone. arrivalAfter(lane,
// k) → the same, k seconds into its turn. spatShipAt(show, t) → where the
// surge's ship is, or null: none out since the show's last surge ended.

import { sinceSurge } from './portalShow';

// where the place takes a visitor through (universes.js's `reach`)
export const THROUGH = 1.45;

// each: where its middle is, how long it is, and how far it is turned from square on to home (about up)
export const STATIONS = Object.freeze([
  Object.freeze({ at: [0, 0.5, 2.3], long: 1.5, yaw: 0 }), // the flagship, over the mouth, longer than the mouth is wide
  Object.freeze({ at: [-2.4, 0.9, 0.3], long: 1.0, yaw: 0.24 }),
  Object.freeze({ at: [2.5, 0.7, 0.55], long: 1.0, yaw: -0.22 }),
  Object.freeze({ at: [-1.9, -0.2, -1.6], long: 0.8, yaw: 0.14 }),
  Object.freeze({ at: [2.0, -0.5, -1.5], long: 0.8, yaw: -0.16 }),
]);

export const headingOf = (yaw) => [Math.sin(yaw), Math.cos(yaw), 0];
// (as if it were a ball its own length across: no part of it is nearer)
export const clearOf = ({ at, long }) => Math.hypot(...at) - long / 2;

// each: the way out (not down the middle: that is the visitor's way in), the
// ship's length, how often one comes, when in that, and how far out it cruises
// (one out of the mouth every eleven seconds or so, three lanes together: the
// owner asked for more going on at the gate)
export const LANES = Object.freeze([
  Object.freeze({ dir: [0.44, 0.86, 0.24], long: 0.6, every: 30, phase: 0, far: 3.6 }),
  Object.freeze({ dir: [-0.52, 0.8, -0.28], long: 0.5, every: 38, phase: 17, far: 3.9 }),
  Object.freeze({ dir: [0.12, 0.78, -0.6], long: 0.45, every: 34, phase: 29, far: 3.3 }),
]);

// the surge's own ship: up and off to the left, clear of the lanes, the
// flagship and the way in. `every` is only how long its turn is (it is gone
// at 0.62 of it, 11 s): the next surge ends 15 s later at the soonest
// (SHOWS.gate's every less its jitter), so one is always gone before the next
export const SPAT = Object.freeze({ dir: [-0.3, 0.82, 0.5], long: 0.55, every: 16, far: 3.4 });

const OUT = 1.6; // seconds from the mouth to its own length again
const NEAR = 1.75; // where it has slowed to a cruise
const JUMP = 1.1; // seconds from cruise to gone
const AWAY = 0.62; // how far through its turn it jumps away
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
};

// → { at, dir, stretch, flash }: its middle, the way it points, how many of
// its own lengths long it is drawn (1 at a cruise), and how much the mouth
// flares for it (1 as it comes out, 0 soon after); null between turns
export const arrivalAt = (lane, t) => arrivalAfter(lane, (((t + lane.phase) % lane.every) + lane.every) % lane.every);

export function arrivalAfter(lane, k) {
  if (!(k >= 0)) return null;
  const dir = unit(lane.dir);
  const jumpAt = lane.every * AWAY;
  let far;
  let stretch = 1;
  let flash = 0;
  if (k < OUT) {
    const e = k / OUT;
    far = 0.1 + (NEAR - 0.1) * (1 - (1 - e) ** 3);
    stretch = 1 + 9 * (1 - e) ** 2;
    flash = (1 - e) ** 2;
  } else if (k < jumpAt) {
    far = NEAR + (lane.far - NEAR) * ((k - OUT) / (jumpAt - OUT));
  } else if (k < jumpAt + JUMP) {
    const j = (k - jumpAt) / JUMP;
    far = lane.far + 5 * j ** 3;
    stretch = 1 + 14 * j ** 2;
  } else return null;
  return { at: dir.map((c) => c * far), dir, stretch, flash };
}

export function spatShipAt(show, t) {
  const k = sinceSurge(show, t);
  return Number.isFinite(k) ? arrivalAfter(SPAT, k) : null;
}
