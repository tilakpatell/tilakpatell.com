// What sweeps over you out in the generated universe, as rules: an ion storm
// front crossing your path (a wall of charged gas that drains the shields
// inside it, by lane 4a's one rule for every ion storm), a comet passing
// close and shedding a shower of ice, and a black hole's tide, dragging
// what's near it in. Pure (no React, DOM or three.js); playSweeps.js plays
// them.
//
// SWEEPS: the kinds of event the sweeps are (director.js's rows)
// STORM = { width, depth, speed, ahead, static, lead }: a front is a slab
//   `width` square and `depth` thick, its middle `ahead` along the nose,
//   moving across your path at `speed`, its near face reaching your path
//   `lead` seconds on (so you see it coming); inside it the HUD scrambles
//   for `static` seconds at a time (lane 4a's SCRAMBLE). The drain is lane
//   4a's (things/rules.js's stormDrain), not a number of this lane's
// stormFront(ship, rand) → { at, n, along, side, speed, width, depth }: at
//   its middle when it starts; n its normal, across the 3D nose (lanes.js's
//   noseFrame) within 30° of its right; along the nose there, the slab's
//   long way; side (1 or −1) which way along n it moves
// stormAt(front, s) → [x, y, z]: its middle s seconds on
// inStorm(front, s, p) → whether p is inside the slab then
// stormPast(front, s, p) → whether its middle has gone past p by twice its depth
// COMETPASS = { pass, speed, life, at, shards, damage, shed, clear }: a
//   comet whose way comes within `pass` of your path, at `speed`, for `life`
//   seconds, at its closest `at` seconds on; it sheds `shards` of ice `shed`
//   seconds short of its closest, each a hit of `damage`; and its way keeps
//   `clear` of anything solid (lanes.js's STORM_CLEAR: past the furthest its
//   shards scatter, grown with a storm's rocks on 2026-12-09; 12 till then)
// cometPass(ship, rand, solids = []) → { from, vel, closest, life, at } | null:
//   its closest point beside where a ship flying on at cruise will be when
//   it's there (`at` seconds on), across or a little toward you, from eight
//   tries round the nose; null with no room
// iceLane(pass) → [from, to]: the shower's lane, along the comet's way
//   through its closest point, from where it sheds
// TIDAL = { range, pull, debris, lane, speed }: a black hole's tide reaches
//   `range` of its reaches out, drawing you in at up to `pull` a second
//   (under the boost, over cruise: throttle up and you're out); it drags in
//   `debris` rocks, and a ship `lane` toward it at `speed`
// tidalPull(hole, p) → { v: [vx, vy, vz], k } | null: shaped as maw.js's
//   pullAt's answer. k = min(1, (1.5 reach / d)²), eased in from its reach
//   (where the Maw's own pull starts and the tide is none) and out at its
//   range; v toward the hole at TIDAL.pull × k. Null at or inside its reach
//   and past its range
// holeFor(zones, p) → the nearest black-hole zone (zones.js's) within
//   TIDAL.range of its reaches, or null
// dragLanes(hole, ship, rand, solids = []) → { debris: [from, to] | null,
//   ship: [a, b, c] | null }: the debris's lane, from beside you to the
//   hole, and a ship's (a straight bezier), from your other side toward it,
//   TIDAL.lane at most and short of its reach; each null when where it
//   starts isn't clear

import { SHIP } from '../ship';
import { STORM_CLEAR, clearance, noseFrame } from '../lanes';

export const SWEEPS = Object.freeze(['stormfront', 'cometpass', 'tidal']);
export const STORM = Object.freeze({ width: 3000, depth: 240, speed: Object.freeze([25, 45]), ahead: 900, static: 1.2, lead: 8 });
export const COMETPASS = Object.freeze({ pass: Object.freeze([40, 90]), speed: Object.freeze([30, 50]), life: 30, at: 6, shards: 36, damage: 4, shed: 4, clear: STORM_CLEAR });
export const TIDAL = Object.freeze({ range: 6, pull: 6, debris: 24, lane: 400, speed: 10 });

const TILT = Math.PI / 6; // (how far a front's normal turns off the right, either way)
const LEAN = 0.6; // (how far a comet's way leans toward you off straight across, at most: radians)
const TRIES = 8;
// where what's dragged in starts, by you: the ship's lane `clear` of anything solid, and the debris's, a storm of
// rocks, `rocks` clear (lanes.js's STORM_CLEAR, past the furthest they scatter: both 10 till a storm's rocks grew)
const BESIDE = Object.freeze({ ahead: [30, 60], aside: [15, 35], rise: 5, clear: 10, rocks: STORM_CLEAR });

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const between = (rand, [a, b]) => a + rand() * (b - a);
const posOf = (ship) => [ship.x, ship.y ?? 0, ship.z];
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// ── the ion storm front ──
export function stormFront(ship, rand) {
  const { f, r, u } = noseFrame(ship);
  const a = (rand() * 2 - 1) * TILT;
  const n = [0, 1, 2].map((k) => r[k] * Math.cos(a) + u[k] * Math.sin(a));
  const side = rand() < 0.5 ? -1 : 1;
  const speed = between(rand, STORM.speed);
  // (off your path on the side it comes from, its near face `lead` seconds from it)
  const off = STORM.depth / 2 + speed * STORM.lead;
  const p = posOf(ship);
  const at = [0, 1, 2].map((k) => p[k] + f[k] * STORM.ahead - n[k] * side * off);
  return { at, n, along: f, side, speed, width: STORM.width, depth: STORM.depth };
}

export const stormAt = (front, s) => {
  const go = front.speed * front.side * s;
  return [front.at[0] + front.n[0] * go, front.at[1] + front.n[1] * go, front.at[2] + front.n[2] * go];
};

export function inStorm(front, s, p) {
  const c = stormAt(front, s);
  const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  if (Math.abs(dot(d, front.n)) > front.depth / 2) return false;
  return Math.abs(dot(d, front.along)) <= front.width / 2 && Math.abs(dot(d, cross(front.n, front.along))) <= front.width / 2;
}

// Seconds before the front has passed a pilot staying at p by two slab depths.
export const stormRemaining = (front, s, p) => {
  const along = dot([p[0] - front.at[0], p[1] - front.at[1], p[2] - front.at[2]], front.n) * front.side;
  return (along + 2 * front.depth) / front.speed - s;
};
export const stormPast = (front, s, p) => stormRemaining(front, s, p) < 0;

// ── the comet's close pass ──
export function cometPass(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const p = posOf(ship);
  const { at } = COMETPASS;
  const ahead = SHIP.cruise * at;
  for (let i = 0; i < TRIES; i++) {
    const a = rand() * Math.PI * 2;
    const n = [0, 1, 2].map((k) => r[k] * Math.cos(a) + u[k] * Math.sin(a));
    const pass = between(rand, COMETPASS.pass);
    const closest = [0, 1, 2].map((k) => p[k] + f[k] * ahead + n[k] * pass);
    // (straight across your path, or leaning toward you: its nearest your path is still `pass`, at closest)
    const lean = rand() * LEAN;
    const across = cross(f, n);
    const w = unit([0, 1, 2].map((k) => across[k] * Math.cos(lean) - f[k] * Math.sin(lean)));
    const speed = between(rand, COMETPASS.speed);
    const vel = w.map((v) => v * speed);
    const from = closest.map((v, k) => v - vel[k] * at);
    const to = closest.map((v, k) => v + vel[k] * (COMETPASS.life - at));
    const mid = from.map((v, k) => (v + to[k]) / 2); // (a straight bezier, even along it)
    if (!solids.length || clearance([from, mid, to], solids, 80) > COMETPASS.clear) return { from, vel, closest, life: COMETPASS.life, at };
  }
  return null;
}

export function iceLane(pass) {
  const { closest, vel } = pass;
  return [closest.map((v, k) => v - vel[k] * COMETPASS.shed), closest.map((v, k) => v + vel[k] * COMETPASS.shed)];
}

// ── a black hole's tide ──
export function tidalPull(hole, p) {
  const v = [hole.at[0] - p[0], hole.at[1] - p[1], hole.at[2] - p[2]];
  const d = Math.hypot(v[0], v[1], v[2]);
  const { reach } = hole;
  if (d <= reach || d > TIDAL.range * reach) return null;
  const k = Math.min(1, ((1.5 * reach) / d) ** 2) * smooth(reach, 1.5 * reach, d) * (1 - smooth((TIDAL.range - 1) * reach, TIDAL.range * reach, d));
  const s = (TIDAL.pull * k) / d;
  return { v: [v[0] * s, v[1] * s, v[2] * s], k };
}

export function holeFor(zones, p) {
  let best = null;
  let bestGap = Infinity;
  for (const z of zones ?? []) {
    if (z?.what !== 'blackhole') continue;
    const d = far(z.at, p);
    if (d > TIDAL.range * z.reach) continue;
    if (d - z.reach < bestGap) {
      best = z;
      bestGap = d - z.reach;
    }
  }
  return best;
}

export function dragLanes(hole, ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const p = posOf(ship);
  const side = rand() < 0.5 ? -1 : 1;
  const beside = (s) => [0, 1, 2].map((k) => p[k] + f[k] * between(rand, BESIDE.ahead) + r[k] * s * between(rand, BESIDE.aside) + u[k] * (rand() * 2 - 1) * BESIDE.rise);
  const clear = (q, by = BESIDE.clear) => solids.every((o) => far(q, o.at) > o.r + by);
  const from = beside(side);
  const debris = clear(from, BESIDE.rocks) ? [from, [...hole.at]] : null;
  const a = beside(-side);
  const toward = unit([hole.at[0] - a[0], hole.at[1] - a[1], hole.at[2] - a[2]]);
  const l = Math.min(TIDAL.lane, far(a, hole.at) - hole.reach);
  const c = a.map((v, k) => v + toward[k] * l);
  const lane = [a, a.map((v, k) => (v + c[k]) / 2), c];
  const ok = clear(a) && l > 0 && (!solids.length || clearance(lane, solids) > BESIDE.clear);
  return { debris, ship: ok ? lane : null };
}
