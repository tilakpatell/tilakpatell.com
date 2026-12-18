// One flight model for every ship someone else flies: it is given a place
// to be (its lane's point, its slot in a formation, the way its run goes)
// and flies there as a ship does. Pure: no three.js, no scene.
//
// - It goes where its nose points: its velocity is always along the nose.
// - It gains and loses speed by thrust along the nose, no more than its size
//   allows (shipMotion.js's limitsFor: about 9 g for a 12 m fighter, 1.5 g for
//   a 150 m corvette).
// - It turns by swinging its nose, no faster than its size allows, and banks
//   into the turn, rolling no faster than its size allows: the turn's pull is
//   on its top, as a ship pulls into a turn.
// - It is steered to its place, critically damped, at a pace its size sets: a
//   fighter answers in about a second, a corvette in several. A place that
//   jumps (a lane re-seated, a slot changed) is flown to, never jumped to.
// - Its steps are the same whatever the frame rate: a frame is flown as
//   steps of at most STEP seconds, the place met along the way taken from
//   where it is at the frame's end and how it moves.
//
// createFlier({ metres, metre }) → flier ({ p, nose, top, speed, bank }):
//   `metres` its length, `metre` a metre in map units.
// seat(flier, p, v): put it at `p` going `v` (map units a second), wings level.
// steer(flier, p, v, dt): fly it `dt` seconds after a place now at `p`, moving
//   at `v`. Writes and returns the flier.
// throttleOf(flier) → 0 to 1: how hard its engines push now (the thrust it is
//   using to hold its pace and change it, over what it has), for the engines.

import { limitsFor } from './shipMotion';

export const STEP = 1 / 120; // seconds: the longest step a frame is flown in
const BANK_REF = 0.1; // a turn's pull, as a share of its thrust, that banks it 45°
const MOST_BANK = 1.9; // radians: the most it banks (about 110°: in space a hard turn is a pull on the top, whichever way that leaves it)
const SKID = 0.1; // the most of a turn's pull it takes out to its side, as a share of its thrust

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => {
  const l = Math.sqrt(dot(a, a));
  if (l > 1e-12) for (let i = 0; i < 3; i++) a[i] /= l;
  return l;
};
const cross = (a, b, out) => {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};

export function createFlier({ metres, metre }) {
  const lim = limitsFor(metres);
  const L = metres * metre;
  const accel = lim.accel * metre;
  // how quickly it's steered to its place: no quicker than it can turn, or
  // than its thrust can move its own length
  const w = 0.75 * Math.min(lim.turn, Math.sqrt(accel / L));
  return {
    metres,
    L,
    accel,
    turn: lim.turn,
    roll: lim.roll,
    w,
    p: [0, 0, 0],
    nose: [0, 0, 1],
    top: [0, 1, 0],
    speed: 0,
    bank: 0,
    push: 0, // the thrust it used last, along the nose, as a share of what it has
    tv: null, // the place's velocity at the last step (for the turn it asks)
    seated: false,
  };
}

export function seat(f, p, v) {
  f.p[0] = p[0];
  f.p[1] = p[1];
  f.p[2] = p[2];
  const n = [v[0], v[1], v[2]];
  const s = norm(n);
  if (s > 1e-9) f.nose = n;
  f.speed = s;
  f.bank = 0;
  f.push = 0;
  f.tv = [v[0], v[1], v[2]];
  f.seated = true;
  levelTop(f);
  return f;
}

// its top with its wings level, then rolled by its bank
const UP = [0, 1, 0];
const right = [0, 0, 0];
const up0 = [0, 0, 0];
function levelTop(f) {
  cross(UP, f.nose, right); // (its right is up × nose: +x for a nose along +z)
  if (norm(right) < 1e-6) {
    right[0] = 1;
    right[1] = right[2] = 0;
  }
  cross(f.nose, right, up0);
  norm(up0);
  const c = Math.cos(f.bank);
  const s = Math.sin(f.bank);
  // banked right (bank > 0): the top leans to its right
  for (let i = 0; i < 3; i++) f.top[i] = up0[i] * c + right[i] * s;
}

const at = [0, 0, 0];
const want = [0, 0, 0];
const side = [0, 0, 0];
const axis = [0, 0, 0];
const ff = [0, 0, 0];

function rotate(v, k, angle) {
  // Rodrigues, k a unit axis
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const kv = dot(k, v);
  cross(k, v, side);
  for (let i = 0; i < 3; i++) v[i] = v[i] * c + side[i] * s + k[i] * kv * (1 - c);
}

export function steer(f, p, v, dt) {
  if (!f.seated) return seat(f, p, v);
  if (!(dt > 0)) return f;
  const n = Math.ceil(dt / STEP - 1e-9);
  const h = dt / n;
  // the place's own turn and speeding up, over the frame (fed forward)
  const tv0 = f.tv ?? v;
  for (let i = 0; i < 3; i++) ff[i] = (v[i] - tv0[i]) / dt;
  for (let k = 1; k <= n; k++) {
    const back = dt - (k - 1) * h; // (seconds before the frame's end, at this step's start)
    const frac = ((k - 1) * h) / dt;
    // the place at this step: back along how it moves from where it ends
    for (let i = 0; i < 3; i++) {
      at[i] = p[i] - v[i] * back;
      const tvi = tv0[i] + (v[i] - tv0[i]) * frac;
      // critically damped, towards the place and its pace, and its own turn fed forward
      want[i] = (at[i] - f.p[i]) * f.w * f.w + (tvi - f.nose[i] * f.speed) * 2 * f.w + ff[i];
    }
    // along the nose: thrust, as much as it has
    const along = dot(want, f.nose);
    const thrust = Math.max(-f.accel, Math.min(f.accel, along));
    f.push = thrust / f.accel;
    f.speed = Math.max(0, f.speed + thrust * h);
    // across it: the pull the turn asks. It banks into it first: its roll
    // aimed by the share of that pull that's out to its side (not up or down)
    for (let i = 0; i < 3; i++) side[i] = want[i] - f.nose[i] * along;
    const asked = Math.sqrt(dot(side, side));
    cross(UP, f.nose, right);
    const level = norm(right) > 1e-6;
    const out = level ? dot(side, right) : 0;
    // (a ship pulls on its top either way, up or down: rolled to put the pull
    // on its top, never past its side; a gentle pull hardly rolls it)
    cross(f.nose, right, up0);
    const lift = dot(side, up0);
    let lean = Math.atan2(lift < 0 ? -out : out, Math.abs(lift)); // (-90° to 90°)
    if (Math.abs(lean - f.bank) > Math.PI / 2) lean -= Math.sign(lean) * Math.PI; // (straight out to its side: whichever way it leans already)
    lean *= asked / (asked + BANK_REF * f.accel);
    const aim = Math.max(-MOST_BANK, Math.min(MOST_BANK, lean));
    const most = f.roll * h;
    f.bank += Math.max(-most, Math.min(most, (aim - f.bank) * Math.min(1, 8 * f.roll * h)));
    levelTop(f);
    // and pulls on its top: what's off to its own side (its wings' edge) is no
    // more than a breath, so a turn waits for its roll
    cross(f.top, f.nose, axis); // (its own right)
    const skid = dot(side, axis);
    const most2 = SKID * f.accel;
    if (Math.abs(skid) > most2) for (let i = 0; i < 3; i++) side[i] -= axis[i] * (skid - Math.sign(skid) * most2);
    const pull = Math.sqrt(dot(side, side));
    if (asked > 1e-9 && pull > 1e-9) {
      // the nose swung towards the pull, no faster than it turns
      const rate = Math.min(f.turn, pull / Math.max(f.speed, 0.5 * f.L));
      cross(f.nose, side, axis);
      if (norm(axis) > 1e-12) {
        rotate(f.nose, axis, rate * h);
        norm(f.nose);
      }
    }
    for (let i = 0; i < 3; i++) f.p[i] += f.nose[i] * f.speed * h;
  }
  // (its own copy, made at seat(), written in place: a new array a ship a
  // frame was the traffic's biggest garbage)
  if (f.tv) {
    f.tv[0] = v[0];
    f.tv[1] = v[1];
    f.tv[2] = v[2];
  } else f.tv = [v[0], v[1], v[2]];
  levelTop(f);
  return f;
}

// how hard its engines push now: enough to hold its pace against nothing
// (a cruise), more as it speeds up, less as it slows
export const throttleOf = (f, cruise = 0.45) => Math.max(0, Math.min(1, cruise + 0.55 * f.push));
