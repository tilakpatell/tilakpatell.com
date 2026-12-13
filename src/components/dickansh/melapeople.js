// The mela's people, as plain data (no three.js, tested in Node): a keeper
// behind every stall's counter and a few at it, buying; people strolling up
// one side of the street and down the other under the bulbs; and riders in
// the giant wheel's cars, two to a car on every other one. ./melacrowd.js
// draws them on the party's crowd (./herocrowd.js) and moves them each frame
// from these rules, so what's here is what's seen.
//
// melaPeople({ detail }) → { rows, strollers, riders }
//   rows: [{ x, y, z, face, kind, seed, …dress }] in ./herofolk.js's shape
//     (face nought looks down +z), every one a Meshy body (./herocrowd.js
//     crowdOf); strollers: [{ row, loop, s0, speed }] (loop: LOOPS's; s0
//     where on it they start, metres; speed: m/s, negative the other way
//     round); riders: [{ row, car, side }] (side: −1 or 1, which half of the
//     car's seat)
// LOOPS: [{ a, z0, z1 }] the strollers' rounds: up the street at x = a, a
//   half circle across at z1, down at x = −a, a half circle back at z0
// loopLength(loop) → metres round it
// alongLoop(loop, s, out?) → { x, z, face } (into `out` if given: a frame makes no garbage): where s metres round it is, and the
//   way it heads there (continuous all the way round: no corner to snap at)
// riderAt(rider, t, wheel, out?) → { x, y, z, face }: a rider on the wheel at time
//   t, sat in their car (which hangs level), facing the street

import { guestOf } from './herodress';
import { MELA, wheelCar } from './melaplan';

export const LOOPS = [
  { a: 3.6, z0: 188, z1: 229 },
  { a: 6.6, z0: 190, z1: 228 },
];

export const loopLength = (l) => 2 * (l.z1 - l.z0) + 2 * Math.PI * l.a;

export function alongLoop(l, s, out = {}) {
  const L = l.z1 - l.z0;
  const arc = Math.PI * l.a;
  const P = 2 * L + 2 * arc;
  let u = s % P;
  if (u < 0) u += P;
  // (up the east side, heading +z)
  const at = (x, z, face) => ((out.x = x), (out.z = z), (out.face = face), out);
  if (u < L) return at(l.a, l.z0 + u, 0);
  u -= L;
  // (across the far end, a half circle about (0, z1) from +x round to −x)
  if (u < arc) {
    const th = u / l.a;
    return at(l.a * Math.cos(th), l.z1 + l.a * Math.sin(th), Math.atan2(-Math.sin(th), Math.cos(th)));
  }
  u -= arc;
  // (down the west side, heading −z)
  if (u < L) return at(-l.a, l.z1 - u, Math.PI);
  u -= L;
  // (back across the near end, about (0, z0) from −x round to +x)
  const th = u / l.a;
  return at(-l.a * Math.cos(th), l.z0 - l.a * Math.sin(th), Math.atan2(Math.sin(th), -Math.cos(th)));
}

// a stalled rider sits this far in front of the car's pivot line (the sit
// clip's hips are SIT_BACK behind the body's feet, so the hips land on the
// tub's middle), a seat's half apart either side
const SIT_BACK = 0.12;
const SEAT = 0.27;
const FEET = 0.08; // (the feet over the tub's floor, which hangs `hang` under the pivot)

export function riderAt({ car, side }, t, w = MELA.wheel, out = {}) {
  const [y, z] = wheelCar(car, t, w);
  out.x = w.x + SIT_BACK;
  out.y = y - w.hang + FEET;
  out.z = z + side * SEAT;
  out.face = Math.PI / 2;
  return out;
}

const hash = (n) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return s - Math.floor(s);
};
// (a bulbs' pole stands at each end of each string: no one stands in one)
const POLES = MELA.strings.flatMap(([x0, z0, x1, z1]) => [
  [x0, z0],
  [x1, z1],
]);
const clearOfPoles = (x, z) => POLES.every(([px, pz]) => Math.hypot(x - px, z - pz) > 0.7);

export function melaPeople({ detail = 'high' } = {}) {
  const low = detail === 'low';
  const rows = [];
  const strollers = [];
  const riders = [];
  const add = (r) => (rows.push({ y: 0, ...r }), rows.length - 1);
  // the stalls: the keeper behind the counter, facing the street, and those at it
  MELA.stalls.forEach((st, k) => {
    const out = st.face === '+x' ? 1 : -1; // (the way the counter looks)
    const facing = out > 0 ? Math.PI / 2 : -Math.PI / 2;
    add({ x: st.x + out * 0.55, z: st.z, face: facing, kind: 'counter', seed: 300 + k * 1.3, ...guestOf(400 + k) });
    const edge = st.x + (out * st.d) / 2;
    const at = low ? [0.6] : [-1.2, 0.2, 1.4];
    at.forEach((dz, n) => {
      if (hash(k * 3.1 + n) < (low ? 0.3 : 0.2)) return; // (not every place at every counter taken)
      const x = edge + out * (0.7 + hash(k + n * 0.7) * 0.25);
      const z = st.z + dz;
      if (!clearOfPoles(x, z)) return;
      add({ x, z, face: -facing + (hash(k * 1.7 + n) - 0.5) * 0.5, kind: n % 2 ? 'wait' : 'stand', seed: 320 + k * 2.1 + n, ...guestOf(500 + k * 3 + n) });
    });
  });
  // the strollers: up one side and down the other, a few the other way round
  const many = low ? 6 : 18;
  for (let i = 0; i < many; i++) {
    const loop = LOOPS[i % LOOPS.length];
    const speed = (1.05 + hash(i * 2.3) * 0.35) * (i % 3 === 2 ? -1 : 1);
    const s0 = (i / many) * loopLength(loop) + hash(i) * 3;
    const p = alongLoop(loop, s0);
    strollers.push({ row: add({ x: p.x, z: p.z, face: p.face + (speed < 0 ? Math.PI : 0), kind: 'walk', seed: 360 + i * 1.9, ...guestOf(600 + i) }), loop: LOOPS.indexOf(loop), s0, speed });
  }
  // the wheel's riders: two to a car, every other car (every fourth on low)
  const every = low ? 4 : 2;
  for (let car = 0; car < MELA.wheel.cars; car += every)
    for (const side of [-1, 1]) {
      const r = { car, side };
      const p = riderAt(r, 0);
      riders.push({ ...r, row: add({ x: p.x, y: p.y, z: p.z, face: p.face, kind: 'sit', seed: 380 + car * 1.1 + side, ...guestOf(700 + car * 2 + side) }) });
    }
  return { rows, strollers, riders };
}
