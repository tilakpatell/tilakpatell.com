// Riding in someone else's ship: where the pilot's ship is, from the poses
// they send (ten a second, each a little late and never on the beat), smooth
// enough to look out of. The gunner's seat (two to a ship: docs/superpowers/
// specs/2026-12-09-ship-interiors-and-crewed-ships-design.md, B3) is a camera
// in that ship, so a kink at every pose, which a ship drawn far off hides
// (protocol.js's sample), would be a stutter ten times a second. Pure (no
// three.js), tested in Node, its maths proved in proofs/Proofs/Crew.lean.
//
// A pose is protocol.js's readPose: { x, y, z, heading, pitch, bank, speed,
// vy, … }. Its velocity is the way ship.js moves it: along the nose, level
// by the pitch's cosine, and vy up (velocityOf).
//
//   spanOf(a, b, gap) → the seconds between two poses as the pilot flew them:
//     the way between them at their own speeds, where they move (the relays
//     deliver each a little late, and never by the same amount, so the gap
//     between arrivals is the pilot's time warped by the network: a segment
//     timed by it runs fast and slow); by the gap between arrivals where they
//     barely move; held between MIN_GAP and four poses' worth
//   pushPose(buf, pose, arrived) → the buffer with it, stamped on the pilot's
//     own clock (the last stamp and its span), with how late it came on that
//     clock (its lag); the oldest let go past KEEP. A pose further from where
//     the last said it would be than a ship can go (snapAt) starts the buffer
//     again: a jump, cut, not flown
//   stepRide(buf, dt) → the buffer dt seconds on: how far behind now it
//     draws (`back`: the least lag seen, and the delay) eased toward what the
//     poses say, by no more than WARP of the time passing, so a change in the
//     network bends time by a few per cent, never a step
//   fitDelay(gaps, lags) → how far behind the newest to draw: a pose's gap
//     and how far the lags run past the least of them, with twice their
//     spread, held between DELAY.least and DELAY.most
//   hermite(p0, v0, p1, v1, T, s), hermiteVel(…) → the cubic between two
//     poses, T seconds apart, s from 0 to 1, and its velocity: its ends are
//     the poses, and its velocity at each end the pose's own
//   rideAt(buf, now) → the ship drawn now: { x, y, z, heading, pitch, bank,
//     speed, vy, vel, ahead, shield, hidden, boost } (ahead: past the newest
//     pose, on its way), or null with nothing to go on or gone quiet
//   follow(f, raw, dt) → { f, at }: the camera on top: what the ride jumps
//     by from one frame to the next, past where its own velocity took it, is
//     held as an offset that fades with FOLLOW_TAU, so the view never steps

import { fromAngles, slerp, toAngles } from './orient';

export const KEEP = 8; // poses kept
export const MIN_GAP = 50; // ms: no two poses taken closer than this
export const NOMINAL = 100; // ms: protocol.js's POSE_MS
export const DELAY = Object.freeze({ least: 110, most: 320 });
export const AHEAD = 0.25; // seconds: on past the newest pose, at most, then held
export const QUIET = 2500; // ms: protocol.js's STALE_MS
export const SNAP = Object.freeze({ base: 25, time: 0.6 }); // units, and seconds of the ship's speed, a pose may be off its guess before it's a jump
export const FOLLOW_TAU = 0.04; // seconds: the offset's fade

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function velocityOf(p) {
  const level = Math.cos(p.pitch || 0) * (p.speed || 0);
  return [-Math.sin(p.heading || 0) * level, p.vy || 0, -Math.cos(p.heading || 0) * level];
}

export const WARP = 0.05; // the clock bends time by no more than this share
export const emptyRide = () => ({ snaps: [], gaps: [], lags: [], cuts: 0, back: null });

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const speedOf = (p) => Math.hypot(...velocityOf(p));
// how far off its guess a pose may be before it's a jump: a ship's own reach in a moment, and some
export const snapAt = (speed) => SNAP.base + SNAP.time * Math.abs(speed || 0);

const SLOW = 10; // units a second: slower than this, the way between two poses says little of the time
// (a ship turning flies an arc, longer than the chord between its ends by
// (θ/2) / sin(θ/2) for θ turned between them)
const arcOver = (va, vb) => {
  const l = Math.hypot(...va) * Math.hypot(...vb);
  if (l < 1e-9) return 1;
  const th = Math.acos(clamp((va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]) / l, -1, 1));
  return th < 1e-4 ? 1 : th / 2 / Math.sin(th / 2);
};
export function spanOf(a, b, gap) {
  const va = velocityOf(a);
  const vb = velocityOf(b);
  const v = (Math.hypot(...va) + Math.hypot(...vb)) / 2;
  const ms = v > SLOW ? ((dist(a, b) * arcOver(va, vb)) / v) * 1000 : gap;
  return clamp(ms, MIN_GAP, 4 * NOMINAL);
}

export function pushPose(buf, pose, arrived) {
  const last = buf.snaps[buf.snaps.length - 1];
  if (!last) return { ...buf, snaps: [{ ...pose, t: arrived, came: arrived }], gaps: [], lags: [0] };
  const span = spanOf(last, pose, arrived - last.came);
  const t = last.t + span;
  const v = velocityOf(last);
  const guess = { x: last.x + v[0] * (span / 1000), y: last.y + v[1] * (span / 1000), z: last.z + v[2] * (span / 1000) };
  if (dist(guess, pose) > snapAt(Math.max(speedOf(last), speedOf(pose)))) return { snaps: [{ ...pose, t: arrived, came: arrived }], gaps: [], lags: [0], cuts: buf.cuts + 1, back: null };
  return { snaps: [...buf.snaps, { ...pose, t, came: arrived }].slice(-KEEP), gaps: [...buf.gaps, span].slice(-KEEP), lags: [...buf.lags, arrived - t].slice(-KEEP), cuts: buf.cuts, back: buf.back };
}

export function stepRide(buf, dt) {
  if (!buf.lags.length) return buf;
  const want = Math.min(...buf.lags) + fitDelay(buf.gaps, buf.lags);
  if (buf.back === null) return { ...buf, back: want };
  const most = WARP * Math.max(0, dt) * 1000;
  return { ...buf, back: buf.back + clamp(want - buf.back, -most, most) };
}

const mean = (list) => list.reduce((a, g) => a + g, 0) / list.length;
const spread = (list) => {
  const m = mean(list);
  return Math.sqrt(mean(list.map((g) => (g - m) ** 2)));
};
export function fitDelay(gaps, lags = []) {
  const gap = gaps.length ? mean(gaps) : NOMINAL;
  const late = lags.length ? mean(lags) - Math.min(...lags) + 2 * spread(lags) : 40;
  return clamp(gap + late, DELAY.least, DELAY.most);
}
// the time on the pilot's clock that's drawn now
export const rideTime = (buf, now) => now - (buf.back ?? fitDelay(buf.gaps, buf.lags));

// the Hermite basis
const h00 = (s) => 2 * s ** 3 - 3 * s ** 2 + 1;
const h10 = (s) => s ** 3 - 2 * s ** 2 + s;
const h01 = (s) => -2 * s ** 3 + 3 * s ** 2;
const h11 = (s) => s ** 3 - s ** 2;
// and its slopes (per unit of s)
const d00 = (s) => 6 * s ** 2 - 6 * s;
const d10 = (s) => 3 * s ** 2 - 4 * s + 1;
const d01 = (s) => -6 * s ** 2 + 6 * s;
const d11 = (s) => 3 * s ** 2 - 2 * s;

export const hermite = (p0, v0, p1, v1, T, s) => h00(s) * p0 + h10(s) * T * v0 + h01(s) * p1 + h11(s) * T * v1;
export const hermiteVel = (p0, v0, p1, v1, T, s) => (T > 0 ? (d00(s) * p0 + d10(s) * T * v0 + d01(s) * p1 + d11(s) * T * v1) / T : v1);

const angles = (q) => toAngles(q);

export function rideAt(buf, now) {
  const { snaps } = buf;
  if (!snaps.length) return null;
  const newest = snaps[snaps.length - 1];
  if (now - newest.came > QUIET) return null;
  const t = rideTime(buf, now);
  for (let i = snaps.length - 1; i > 0; i--) {
    const a = snaps[i - 1];
    const b = snaps[i];
    if (t < a.t || t > b.t) continue;
    const T = (b.t - a.t) / 1000;
    const s = T > 0 ? (t - a.t) / (b.t - a.t) : 1;
    const va = velocityOf(a);
    const vb = velocityOf(b);
    const pos = ['x', 'y', 'z'].map((k, j) => hermite(a[k], va[j], b[k], vb[j], T, s));
    const vel = ['x', 'y', 'z'].map((k, j) => hermiteVel(a[k], va[j], b[k], vb[j], T, s));
    const { heading, pitch, bank } = angles(slerp(fromAngles(a.heading, a.pitch, a.bank), fromAngles(b.heading, b.pitch, b.bank), s));
    return { x: pos[0], y: pos[1], z: pos[2], heading, pitch, bank, speed: a.speed + (b.speed - a.speed) * s, vy: a.vy + (b.vy - a.vy) * s, vel, ahead: false, shield: b.shield, hidden: b.hidden, boost: b.boost };
  }
  if (t < snaps[0].t) {
    const o = snaps[0];
    return { x: o.x, y: o.y, z: o.z, heading: o.heading, pitch: o.pitch, bank: o.bank, speed: o.speed, vy: o.vy, vel: velocityOf(o), ahead: false, shield: o.shield, hidden: o.hidden, boost: o.boost };
  }
  // past the newest: on along its own way a little, then held
  const ahead = clamp((t - newest.t) / 1000, 0, AHEAD);
  const v = velocityOf(newest);
  return { x: newest.x + v[0] * ahead, y: newest.y + v[1] * ahead, z: newest.z + v[2] * ahead, heading: newest.heading, pitch: newest.pitch, bank: newest.bank, speed: newest.speed, vy: newest.vy, vel: v, ahead: true, shield: newest.shield, hidden: newest.hidden, boost: newest.boost };
}

// The camera over the ride. A ride is smooth while it's between poses; at the
// moment a pose comes in for the part it was guessing, it moves to the curve
// it should be on. That step (where the ride is now, against where its last
// frame and its velocity said it would be) is kept as an offset and faded by
// e^(−dt / FOLLOW_TAU): the view is where the ride is, plus less and less of
// where it was. A step bigger than a jump's is a cut and kept as none.
export const emptyFollow = () => ({ last: null, offset: [0, 0, 0] });

export function follow(f, raw, dt) {
  const k = Math.exp(-Math.max(0, dt) / FOLLOW_TAU);
  let offset = f.offset;
  if (f.last) {
    const jump = [0, 1, 2].map((i) => f.last.raw[i] + f.last.vel[i] * dt - [raw.x, raw.y, raw.z][i]);
    offset = Math.hypot(...jump) > snapAt(Math.hypot(...raw.vel)) ? [0, 0, 0] : offset.map((o, i) => (o + jump[i]) * k);
  }
  const at = [raw.x + offset[0], raw.y + offset[1], raw.z + offset[2]];
  return { f: { last: { raw: [raw.x, raw.y, raw.z], vel: raw.vel }, offset }, at };
}
