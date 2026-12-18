// The hangar's eight berths (./hangar.js: two racks of four, either side of the flight line) and the
// fighter each holds, at its true size on the one ruler (src/data/hulls.js's HULLS.tie, 7.24 m).
// Pure: no three.js. ./fighters.js draws the site's own model (src/lib/three/imperial.js) at the
// mounts given here; ./hangar.js keeps a walker out of the footprints.
import { HULLS } from '../../data/hulls';

// Where the racks stand (the owner's layout, kept as he set it): x ±9.78, four rows, each fighter
// turned 0.72 rad towards the flight line, its ball 4.13 m over the deck.
export const BERTHS = Object.freeze({ x: 9.78, rows: Object.freeze([-22.2, -9.4, 3.4, 16.2]), turn: 0.72, body: 4.13, board: 4.6 });

// The file's own bounds (public/models/imperial/tie-fighter.glb, read with gltf-transform on 2026-12-17:
// every vertex in the scene's frame), in its own units, nose along +Z. The .lo cut's box is the same to
// a millimetre; the .far cut's is 2 to 19 cm smaller, and is fitted by its own box when drawn.
export const FIGHTER_BOX = Object.freeze({ min: Object.freeze([-3.025, -3.542, -3.09]), max: Object.freeze([3.025, 3.542, 3.09]) });
// Where its solid parts are, in the same units: the wings' panels from |x| 2.5 to 3.025 and the whole
// length; the ball and its pylons inside |x| 2.2, from z −1.17 to 0.98.
const SOLID = Object.freeze({ wing: [2.5, 3.025], length: 3.09, ball: 1.17 });
// how far a walker's middle is kept from anything solid (the margin the drawn-from-primitives berths kept)
const MARGIN = 0.5;

export function berthsOf({ x, rows, turn, body, board } = BERTHS) {
  const out = [];
  for (const side of [-1, 1]) for (const z of rows) {
    const a = -side * turn, forward = [Math.sin(a), 0, Math.cos(a)];
    out.push({ position: [side * x, body, z], forward, yaw: a, boarding: [side * x + board * forward[0], 1.8, z + board * forward[2]] });
  }
  return out;
}

// The scale that makes the file its row's length (the longer of its length and span, as the flight code
// fits a hull), and its box's middle, to stand it on.
export function fitFighter(box = FIGHTER_BOX, metres = HULLS.tie.metres) {
  const size = box.max.map((v, i) => v - box.min[i]);
  const scale = metres / Math.max(size[0], size[2]);
  return { scale, centre: box.max.map((v, i) => (v + box.min[i]) / 2), half: size.map((s) => (s * scale) / 2) };
}

// A berth's mount, column-major (three.js's Matrix4.elements): the box's middle on the berth, its
// lowest point on the deck, turned to the berth's yaw, at the fitted scale.
export function mountOf(berth, { scale, centre, half }) {
  const c = Math.cos(berth.yaw), s = Math.sin(berth.yaw), k = scale;
  const t = [berth.position[0], half[1], berth.position[2]];
  // R_y(yaw) · S(k), then the box's middle taken to the origin
  const m = [c * k, 0, -s * k, 0, 0, k, 0, 0, s * k, 0, c * k, 0, 0, 0, 0, 1];
  for (let i = 0; i < 3; i++) m[12 + i] = t[i] - (m[i] * centre[0] + m[4 + i] * centre[1] + m[8 + i] * centre[2]);
  return m;
}

// Whether a walker's middle at (x, z) on the deck is inside a fighter's footprint, kept a margin off.
export function solidAt(x, z, { scale } = fitFighter(), { x: bx, rows, turn } = BERTHS) {
  const wingIn = SOLID.wing[0] * scale - MARGIN, wingOut = SOLID.wing[1] * scale + MARGIN;
  const length = SOLID.length * scale + MARGIN, ball = SOLID.ball * scale + MARGIN;
  const c = Math.cos(turn), s = Math.sin(turn), dx = Math.abs(x) - bx;
  for (const row of rows) {
    const dz = z - row;
    const lateral = Math.abs(dx * c + dz * s), along = dz * c - dx * s;
    if (lateral > wingIn && lateral < wingOut && Math.abs(along) < length) return true;
    if (lateral <= wingIn && Math.abs(along) < ball) return true;
  }
  return false;
}
