// What a mined-out moon's miners left: the rigs still standing on its skin,
// in a camp or three, and the ring of tailings they threw up round it, with a
// hulk or two of the haulers that worked it. systems.js says which moons are
// mined (one in ten, `mined`); the look and the card showed it and nothing
// was drawn near it. This is what to draw, from a stream of the moon's own,
// so the moon is the same with it or without. Never stored, no ids: it is
// scenery, inside the moon's park (the ring's edge is under the 1.9 radii a
// ship parks past), and nothing of it is solid. Pure (no three.js).
//
// WORKINGS: its numbers, all in the moon's radii but the counts
// workingsOf(moon) → null for a moon not mined, else {
//   camps: [{ up: [x, y, z], pit, tanks: [{ up, size, turn }] }]  where on the skin each camp is (a unit
//                                         vector), how wide the pit cut at its middle, and the tanks by it
//   rigs:  [{ camp, up, tall, turn, lamp, kind: 'tower' | 'derrick' }]  a rig standing on the skin by its camp: its foot at `up`, its height,
//                                         how it is turned about `up`, and whether its lamp still burns
//   ring:  { axis: [x, y, z], inner, outer }  the tailings' ring, about a tilted axis
//   tailings: [{ at: [x, y, z], size, turn: [a, b, c] }]  its pieces, where each is round the moon's middle
//   hulks: [{ at, size, turn }]           a dead hauler or two, out by the ring
// }

import { hash64, int, range, rngOf } from './seed';

export const WORKINGS = Object.freeze({
  camps: [1, 3],
  rigs: [3, 6], // (a camp)
  spread: 0.14, // (how far round the skin a camp's rigs stand from its middle, radians)
  tall: [0.045, 0.095],
  lattice: 0.5, // (the share of rigs that are open derricks; the rest are stepped towers)
  tanks: [2, 4], // (a camp: by its pit, inside the rigs)
  tank: [0.012, 0.02],
  pit: [0.022, 0.036], // (the cut at a camp's middle, its radius)
  lamps: 0.6, // (the share of rigs whose lamp still burns)
  ring: { inner: [1.3, 1.4], width: [0.12, 0.28], tilt: 0.5, thick: 0.03 },
  tailings: [60, 110],
  piece: [0.006, 0.024],
  hulks: [0, 2],
  hulk: [0.07, 0.12],
});

const TAU = 2 * Math.PI;
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a point evenly anywhere on the unit ball's skin
const anywhere = (rng) => {
  const y = range(rng, -1, 1);
  const a = rng() * TAU;
  const s = Math.sqrt(1 - y * y);
  return [s * Math.cos(a), y, s * Math.sin(a)];
};
// two unit vectors square to n and to each other
const frame = (n) => {
  const u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
  return [u, cross(n, u)];
};

export function workingsOf(moon) {
  if (!moon?.mined) return null;
  const rng = rngOf(hash64(moon.seed, 'workings'));
  const camps = [];
  const rigs = [];
  const campCount = int(rng, ...WORKINGS.camps);
  for (let c = 0; c < campCount; c++) {
    const up = anywhere(rng);
    const [u, v] = frame(up);
    const camp = { up, pit: 0, tanks: [] };
    camps.push(camp);
    // a point on the skin, d round from the camp's middle along the bearing a
    const off = (a, d) => unit([up[0] * Math.cos(d) + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * Math.sin(d), up[1] * Math.cos(d) + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * Math.sin(d), up[2] * Math.cos(d) + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * Math.sin(d)]);
    const n = int(rng, ...WORKINGS.rigs);
    const first = rng() * TAU;
    for (let k = 0; k < n; k++) {
      // (round the camp's middle, never on it, the pit is there; each in its own share of the way round,
      // so no rig stands in another)
      const a = first + ((k + range(rng, 0.35, 0.65)) * TAU) / n;
      const d = range(rng, 0.7, 1) * WORKINGS.spread;
      const at = off(a, d);
      rigs.push({ camp: c, up: at, tall: range(rng, ...WORKINGS.tall), turn: rng() * TAU, lamp: rng() < WORKINGS.lamps, kind: rng() < WORKINGS.lattice ? 'derrick' : 'tower' });
    }
    // the pit cut at its middle, and the tanks between it and the rigs
    camp.pit = range(rng, ...WORKINGS.pit);
    const tanks = int(rng, ...WORKINGS.tanks);
    const start = rng() * TAU;
    for (let k = 0; k < tanks; k++) camp.tanks.push({ up: off(start + ((k + range(rng, 0.2, 0.8)) * TAU) / tanks, range(rng, 0.46, 0.6) * WORKINGS.spread), size: range(rng, ...WORKINGS.tank), turn: rng() * TAU });
  }
  const R = WORKINGS.ring;
  const lean = range(rng, -R.tilt, R.tilt);
  const about = rng() * TAU;
  const axis = unit([Math.sin(lean) * Math.cos(about), Math.cos(lean), Math.sin(lean) * Math.sin(about)]);
  const inner = range(rng, ...R.inner);
  const ring = { axis, inner, outer: inner + range(rng, ...R.width) };
  const [u, v] = frame(axis);
  const round = (size) => {
    const a = rng() * TAU;
    // (thicker towards the ring's middle, as a ring thrown up from one camp would be)
    const d = ring.inner + (ring.outer - ring.inner) * (rng() + rng()) * 0.5;
    const h = range(rng, -R.thick, R.thick);
    return { at: [(u[0] * Math.cos(a) + v[0] * Math.sin(a)) * d + axis[0] * h, (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * d + axis[1] * h, (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * d + axis[2] * h], size, turn: [rng() * TAU, rng() * TAU, rng() * TAU] };
  };
  const tailings = Array.from({ length: int(rng, ...WORKINGS.tailings) }, () => round(range(rng, ...WORKINGS.piece)));
  const hulks = Array.from({ length: int(rng, ...WORKINGS.hulks) }, () => round(range(rng, ...WORKINGS.hulk)));
  return { camps, rigs, ring, tailings, hulks };
}
