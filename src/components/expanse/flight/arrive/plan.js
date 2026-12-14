// A generated planet's way in, flown (the decision: docs/decisions/2026-12-13-a-generated-planet-is-arrived-at-by-one-seeded-flight.md,
// extending 2026-12-12's “arrivals are flown, not filmed”). The ship dived into the planet's air on the
// universe map and the page came up under the cloud it dove through; this is what the flight then shows
// before it hands the stick over: one arrival for every generated planet, two kinds, seeded by the
// planet and the spot so the same dive comes down the same way every time.
//   smooth  out of the cloud deck in a steep dive, a long pull-out onto the track the ship dove along,
//           and level onto exactly the flight's own start (lib/land/flight/arrival.js's ARRIVE), at its
//           speed and with no turn left in it: the flight goes on from there, the player's own
//   skim    a crash with nowhere dry in reach (a sea or lava world): the same dive, down to skim the
//           surface, and a pull-up onto ARRIVE
//   crash   lib/landing.js's crash on the flight's own ground: a falling body out of the cloud, the
//           strike on a dry spot ahead, a bounce, a plough and a slew to rest, the camera round onto
//           the flight's view of the parked wreck; the flight goes on from there with the ship down
// Pure: no three; the ground is the caller's (the flight's groundAt: the finest leaf in, else the field).
//
// The flight's ship: { x, y, z, pitch, yaw, roll, speed, vy } in metres, its nose (−sin yaw, −cos yaw)
// on the ground's plane, pitch up positive, roll > 0 the right wing down (./flightRules.js). The
// landing's: lib/landing.js's { at (the hull's bottom), heading, pitch, bank }, heading as yaw, its bank
// three's z turn, so the flight's roll is −bank.
//
//   ARRIVE_IN → { smooth, skim, crash }: the numbers each kind flies by
//   seedOf(spec, start) → (k) → 0…1: the arrival's dice, the same for one planet and spot
//   smoothPath({ start, yaw }, groundAt, rnd, { water, low }) → { T, at(t) → ship, beat(t), low, over }:
//     out of the cloud and level onto ARRIVE (`low`: down to skim the surface on the way, `over` m
//     over it: ARRIVE_IN.skim's `over`, else its `high` where the low path meets the ground, else no
//     skim, `low` and `over` null)
//   strikeSpot(groundAt, aim, yaw, { water, reach }) → { x, z } | null: the nearest dry, not too steep
//     point to `aim` within `reach` whose plough line ahead (PLOUGH m along `yaw`) is dry too
//   crashWorld({ start, yaw }, groundAt, rnd, { water, scale, view, strike }) → { hit, facing, world } | null:
//     makeLanding's world, its strike, and the rest's heading the camera's last view is set behind
//   arrivalOf({ outcome, landing, spec, groundAt, water, scale, view, reduced, strike }) → null (none: the
//     flight starts as it always has, at ARRIVE; `outcome` the page's `arrival` prop, 'smooth' or
//     'crash', and `landing` the flight's own, lib/land/flight/arrival.js's landingOf), or {
//     kind: 'smooth' | 'skim' | 'crash', T (s), still (s: from here any input hands over at once: the
//     crash at rest, its phase 'down'; a skim level along the surface, flying on from where it is;
//     none for a smooth one, whose whole is short; HANDS_BY at most), at(t) → { ship, camera: { at, look, fov } | null (the flight's own chase), beat },
//     end: { phase: 'fly' | 'down', ship }, landing (makeLanding's, for the puffs), plan, hit }
//   poseOf(q, lift) → the flight's ship from a landing's ship pose
//   clearingOf(arrival) → [{ a: [x, z], b?, r }]: what a crash clears of clutter (../groundCore.js's
//     clear): capsules along its plough, strike to rest, and a circle round its rest; none for another kind

import { arrivalShip, ARRIVE } from '../../../../lib/land/flight/arrival.js';
import { hash64 } from '../../../../lib/land/flight/hash.js';
import { headingOf, makeLanding, FALCON } from '../../../../lib/landing.js';

const G = 9.81;
const DRY = 2; // m over the water's level: dry, as touchdown.js's LAND.dry
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth01 = (k) => {
  const u = clamp(k, 0, 1);
  return u * u * (3 - 2 * u);
};
const mix = (a, b, k) => a + (b - a) * k;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const ahead = (yaw) => [-Math.sin(yaw), 0, -Math.cos(yaw)];

export const ARRIVE_IN = {
  // out of the cloud steeply and fast (pitch rad, m/s), down and onto ARRIVE over T s; the way it
  // turns onto the track (rad off it, seeded either way)
  smooth: { T: 6, pitch: -0.75, speed: 230, off: [0.12, 0.35], clear: 60, out: [0, 1.2], level: 1.5, ends: 'land' },
  // a calm dive set down (`smooth.ends` 'land'; 'fly' flies on as it did): on a flat dry site found
  // within `reach` of an aim `aim` m ahead, flat to `flat` over `r` m round it, sampled `step` apart;
  // Hogwarts' own way down turned onto it, its turn at the hover `turn` rad (seeded either way), its
  // approach kept `clear` m over the ground till `low` s, tried along the dive's way and `tries` off it
  land: { aim: [700, 1100], reach: 1350, step: 40, r: 25, flat: 0.08, turn: [0.9, 1.6], clear: 6, low: 4.25, tries: [0, 0.5, -0.5, 1, -1], down: 6.6 },
  // down to `over` m above the surface over T1 s, along it level at `speed`, `far` m short of the
  // start, then up onto ARRIVE; `high` where anything under the low path (an islet, a stack, a reef)
  // stands within `clear` m of it, and no skim at all (the smooth path) where even that would meet it
  skim: { T1: 5, over: 5, high: 14, clear: 4, speed: 150, far: 1000 },
  // out of the cloud `out` m over the strike, going `level` m/s along and `sink` down (each seeded by
  // ±`vary`), aimed `aim` m ahead within `off` rad of the track; the strike looked for within the
  // plough's length and a kilometre more of the aim, no steeper than `slope`
  crash: { out: 170, level: 72, sink: 34, vary: 0.1, aim: [900, 1400], off: 0.26, slope: 0.3, step: 40, reach: 1350 },
};
// s: the most any arrival keeps the stick from the player (a crash's rest, a skim's bottom, a
// smooth one's whole): the owner's call 5, “never more than about 9 s”
export const HANDS_BY = 9.6;
export const PLOUGH = 350; // m: as far as a plough runs past its strike, at most (checked dry)

// ── the dice ──
export function seedOf(spec, start) {
  const id = spec?.seed ?? spec?.id ?? 0;
  const at = Array.isArray(start) ? start.map((v) => Math.round(v / 10)) : [0, 0];
  const h = hash64('arrive', String(id), at[0], at[1]);
  const lo = Number(h & 0xffffffffn) >>> 0;
  const hi = Number((h >> 32n) & 0xffffffffn) >>> 0;
  return (k) => {
    // (a small mix of the two halves with k: the same k, the same number)
    let x = (lo ^ Math.imul(k + 1, 0x9e3779b1) ^ hi) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  };
}

// ── a flown path: a quintic between two poses, each its place, its velocity and no push ──
function quintic(p0, v0, p1, v1, T) {
  const at = (u) => {
    const u2 = u * u, u3 = u2 * u, u4 = u3 * u, u5 = u4 * u;
    const h0 = 1 - 10 * u3 + 15 * u4 - 6 * u5;
    const h1 = u - 6 * u3 + 8 * u4 - 3 * u5;
    const h4 = -4 * u3 + 7 * u4 - 3 * u5;
    const h5 = 10 * u3 - 15 * u4 + 6 * u5;
    return [0, 1, 2].map((j) => h0 * p0[j] + h1 * v0[j] * T + h4 * v1[j] * T + h5 * p1[j]);
  };
  return (t) => at(clamp(t / T, 0, 1));
}

// the ship along a path at t: its place, and its nose and bank from how it goes (a turn banked as
// the air turns it: roll from the turn's rate), its height kept `clear` over the ground
function shipOn(place, t, groundAt, clear, h = 1 / 120) {
  const a = place(t - h);
  const p = place(t);
  const b = place(t + h);
  const v = [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h), (b[2] - a[2]) / (2 * h)];
  const flat = Math.hypot(v[0], v[2]);
  const yaw = headingOf(v[0], v[2]);
  const was = place(t - 2 * h);
  const yawWas = headingOf((p[0] - was[0]) / (2 * h), (p[2] - was[2]) / (2 * h));
  const rate = Math.atan2(Math.sin(yaw - yawWas), Math.cos(yaw - yawWas)) / (2 * h);
  const g = groundAt(p[0], p[2]);
  const y = finite(g) ? Math.max(p[1], g + clear) : p[1];
  return { x: p[0], y, z: p[2], pitch: Math.atan2(v[1], flat), yaw, roll: clamp(Math.atan((-rate * flat) / G), -0.9, 0.9), speed: Math.hypot(flat, v[1]), vy: v[1] };
}

const velocity = (yaw, pitch, speed) => [-Math.sin(yaw) * Math.cos(pitch) * speed, Math.sin(pitch) * speed, -Math.cos(yaw) * Math.cos(pitch) * speed];

export function smoothPath(landing, groundAt, rnd, { water = null, low = false } = {}) {
  const S = ARRIVE_IN.smooth;
  const end = arrivalShip(landing, groundAt);
  const E = [end.x, end.y, end.z];
  const v1 = velocity(end.yaw, ARRIVE.pitch, ARRIVE.speed);
  const side = rnd(1) < 0.5 ? -1 : 1;
  const off = side * mix(S.off[0], S.off[1], rnd(2));
  const yaw0 = end.yaw + off;
  const v0 = velocity(yaw0, S.pitch, S.speed);
  // (where it comes out of the cloud: as far back and up as the two speeds carry it over T, so the
  // path neither overshoots nor sags; the turn onto the track taken on the way)
  const back = (from, vFrom, vTo, T, yawBack) => {
    const h = (T * (Math.hypot(vFrom[0], vFrom[2]) + Math.hypot(vTo[0], vTo[2]))) / 2;
    const dy = (T * (vTo[1] + vFrom[1])) / 2;
    return add([from[0], from[1] - dy, from[2]], ahead(yawBack), -h);
  };
  const K = ARRIVE_IN.skim;
  const legsAt = (over) => {
    if (over == null) {
      const P0 = back(E, v0, v1, S.T, (yaw0 + end.yaw) / 2);
      return [{ T: S.T, place: quintic(P0, v0, E, v1, S.T) }];
    }
    const L0 = add(E, ahead(end.yaw), -K.far);
    const floor = Math.max(groundAt(L0[0], L0[2]), water?.level ?? -Infinity);
    const L = [L0[0], (finite(floor) ? floor : E[1] - ARRIVE.up) + over, L0[2]];
    const vL = velocity(end.yaw, 0, K.speed);
    const P0 = back(L, v0, vL, K.T1, (yaw0 + end.yaw) / 2);
    const T2 = (2 * K.far) / (K.speed + Math.hypot(v1[0], v1[2]));
    return [
      { T: K.T1, place: quintic(P0, v0, L, vL, K.T1) },
      { T: T2, place: quintic(L, vL, E, v1, T2) },
    ];
  };
  // (one place along all the legs; past the ends, flown on straight at the end's velocity, so the
  // differences at the ends see the speed the path has there)
  const placeOn = (legs) => {
    const T = legs.reduce((s, l) => s + l.T, 0);
    return (t) => {
      if (t <= 0) return add(legs[0].place(0), v0, t);
      let u = t;
      for (const l of legs) {
        if (u <= l.T) return l.place(u);
        u -= l.T;
      }
      return add(E, v1, t - T);
    };
  };
  // (a low path clear of the ground under all of it, `clear` m: never a skim through rock)
  const clears = (legs) => {
    const T = legs.reduce((s, l) => s + l.T, 0);
    const p = placeOn(legs);
    for (let t = 0; t <= T; t += 1 / 30) {
      const q = p(t);
      const g = groundAt(q[0], q[2]);
      if (finite(g) && g + K.clear > q[1]) return false;
    }
    return true;
  };
  let over = null;
  let legs = legsAt(null);
  if (low) {
    for (const h of [K.over, K.high]) {
      const tried = legsAt(h);
      if (clears(tried)) {
        over = h;
        legs = tried;
        break;
      }
    }
  }
  const T = legs.reduce((s, l) => s + l.T, 0);
  const place = placeOn(legs);
  const clear = over != null ? 0 : S.clear;
  const at = (t) => (t >= T ? { ...end, vy: v1[1] } : shipOn(place, Math.max(0, t), (x, z) => Math.max(groundAt(x, z), water?.level ?? -Infinity), clear));
  const beat = (t) => (t < S.out[1] ? 'out' : t >= T ? 'flight' : t >= T - S.level ? 'level' : over != null && t >= legs[0].T - 1 && t < legs[0].T + 2 ? 'skim' : 'dive');
  // (a skim's bottom: level along the surface, the stick handed over from here on any input)
  return { T, at, beat, place, low: over != null ? legs[0].T : null, over };
}

// ── the crash ──
const dryAt = (groundAt, water) => (x, z) => {
  const h = groundAt(x, z);
  return finite(h) && h >= (water?.level ?? -Infinity) + DRY;
};

export function strikeSpot(groundAt, aim, yaw, { water = null, reach = ARRIVE_IN.crash.reach, step = ARRIVE_IN.crash.step, slope = ARRIVE_IN.crash.slope } = {}) {
  const dry = dryAt(groundAt, water);
  const f = 9;
  const way = ahead(yaw);
  const fits = (x, z) => {
    if (!dry(x, z)) return false;
    const sx = Math.abs(groundAt(x + f, z) - groundAt(x - f, z));
    const sz = Math.abs(groundAt(x, z + f) - groundAt(x, z - f));
    if (!(Math.max(sx, sz) / (2 * f) <= slope)) return false;
    for (let d = PLOUGH / 7; d <= PLOUGH + 1e-6; d += PLOUGH / 7) if (!dry(x + way[0] * d, z + way[2] * d)) return false;
    return true;
  };
  // rings outward from the aim, nearest first (each ring's points by angle from the track)
  const n = Math.ceil(reach / step);
  for (let r = 0; r <= n; r++) {
    const ring = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        if ((i * i + j * j) * step * step > reach * reach) continue;
        ring.push([i * step, j * step]);
      }
    }
    ring.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    for (const [dx, dz] of ring) if (fits(aim[0] + dx, aim[1] + dz)) return { x: aim[0] + dx, z: aim[1] + dz };
  }
  return null;
}

export function crashWorld(landing, groundAt, rnd, { water = null, scale = 1, view = {}, strike = null } = {}) {
  const C = ARRIVE_IN.crash;
  const off = (rnd(3) * 2 - 1) * C.off;
  const way = landing.yaw + off;
  const dist = mix(C.aim[0], C.aim[1], rnd(4));
  const aim = [landing.start[0] + ahead(way)[0] * dist, landing.start[1] + ahead(way)[2] * dist];
  // (a strike held: the plan made again on finer ground comes down where the first did, if it is dry still)
  const held = strike && dryAt(groundAt, water)(strike[0], strike[1]) ? { x: strike[0], z: strike[1] } : null;
  const hit = held ?? strikeSpot(groundAt, aim, way, { water });
  if (!hit) return null;
  const k = 1 + (rnd(5) * 2 - 1) * C.vary;
  const v = [ahead(way)[0] * C.level * k, -C.sink * (2 - k), ahead(way)[2] * C.level * k];
  const side = rnd(6) < 0.5 ? -1 : 1;
  const { back = 19, up = 5, fov = 62, rest = 2.5 } = view;
  const MIDDLE = FALCON.middle * scale;
  const ground = (x, z) => {
    const h = groundAt(x, z);
    return finite(h) ? h : (water?.level ?? 0);
  };
  // (stand() is handed the rest's place alone: its heading is read from here, set from a first run)
  const facing = { heading: landing.yaw };
  return {
    hit: [hit.x, hit.z],
    facing,
    world: {
      ground,
      scale,
      // (you are in the ship: the flight's own view of it parked, behind it and over it, at the wreck)
      stand: (at) => {
        const h = facing.heading;
        const b = [Math.sin(h), 0, Math.cos(h)];
        const mid = [at[0], at[1] + rest + MIDDLE * 0.3, at[2]];
        return { walker: { at: [at[0] - Math.cos(h) * 12 * scale, at[2] + Math.sin(h) * 12 * scale], yaw: h }, end: { at: add(add(mid, b, back), [0, 1, 0], up), look: mid, fov } };
      },
      crash: {
        hit: [hit.x, hit.z],
        out: C.out,
        v,
        camera: ({ impact, rest: r, way: w, right }) => ({
          back: (t) => 24 + Math.min(t, impact),
          up: (t) => 10 + 1.5 * Math.min(t, impact),
          side: (t) => side * (5 + 2 * Math.min(t, impact)),
          w: (t) => mix(5, 3.4, smooth01(t / impact)),
          watch: { at: impact, spot: add(add(add(r, right, side * 42), w, -26), [0, 1, 0], 20), w: 0.75 },
          fov: 56,
        }),
      },
      smoke: scale,
    },
  };
}
export const poseOf = (q, lift = 2.5) => ({ x: q.at[0], y: q.at[1] + lift, z: q.at[2], pitch: q.pitch, yaw: q.heading, roll: -q.bank, speed: q.speed, vy: 0 });

function crashArrival(landing, groundAt, rnd, opts) {
  const made = crashWorld(landing, groundAt, rnd, opts);
  if (!made) return null;
  const lift = opts.view?.rest ?? 2.5;
  const land = makeLanding(made.world);
  // (the fall first, for the rest's heading; then the plan whose camera ends on the view of it)
  const first = land.landingPlan('crash');
  if (!first || first.impact == null || first.still == null) return null;
  made.facing.heading = first.rest.heading;
  const plan = land.landingPlan('crash');
  const dry = dryAt(groundAt, opts.water);
  if (!dry(plan.rest.at[0], plan.rest.at[2])) return null;
  const rest = poseOf(plan.rest, lift);
  const end = { phase: 'down', ship: { ...rest, pitch: 0, roll: 0, speed: 0 } };
  const beat = (t) => (t < 1.2 ? 'out' : t < plan.impact ? 'fall' : t < plan.impact + 0.6 ? 'strike' : t < plan.still ? 'plough' : t < plan.T ? 'rest' : 'down');
  const at = (t) => {
    if (t >= plan.T) return { ship: end.ship, camera: plan.camera[plan.camera.length - 1], beat: 'down' };
    const now = land.landingAt(plan, Math.max(0, t));
    // (its climb, as the flight's HUD reads it: how fast it falls, from the plan round t)
    const h = plan.step;
    const vy = t > h ? (land.landingAt(plan, t + h).ship.at[1] - land.landingAt(plan, t - h).ship.at[1]) / (2 * h) : 0;
    return { ship: { ...poseOf(now.ship, lift), vy }, camera: now.camera, beat: beat(t) };
  };
  return { kind: 'crash', T: plan.T, still: plan.still, at, end, landing: land, plan, hit: made.hit };
}

// ── the calm dive set down ──
// the nearest dry site to `aim` flat enough to set down on: its ground round it, `r` m out at eight
// points, within `flat` of its middle's (at most 9 groundAt reads a point, rings `step` apart to
// `reach`: 9 × 3,577 = 32,193 reads at most)
export function landSpot(groundAt, aim, { water = null, reach = ARRIVE_IN.land.reach, step = ARRIVE_IN.land.step, r = ARRIVE_IN.land.r, flat = ARRIVE_IN.land.flat } = {}) {
  const level = water?.level ?? -Infinity;
  const fits = (x, z) => {
    const h = groundAt(x, z);
    if (!(finite(h) && h >= level + DRY)) return false;
    for (let k = 0; k < 8; k++) {
      const w = (k / 8) * Math.PI * 2;
      const g = groundAt(x + Math.cos(w) * r, z + Math.sin(w) * r);
      if (!(finite(g) && g >= level + DRY && Math.abs(g - h) <= flat * r)) return false;
    }
    return true;
  };
  const n = Math.ceil(reach / step);
  for (let k = 0; k <= n; k++) {
    const ring = [];
    for (let i = -k; i <= k; i++) {
      for (let j = -k; j <= k; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== k) continue;
        if ((i * i + j * j) * step * step > reach * reach) continue;
        ring.push([i * step, j * step]);
      }
    }
    ring.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    for (const [dx, dz] of ring) if (fits(aim[0] + dx, aim[1] + dz)) return { x: aim[0] + dx, z: aim[1] + dz };
  }
  return null;
}

// Hogwarts' way down (hogwarts/rules/landing.js's smooth), in the site's own frame: [t, [side, up,
// back], [side, up, along] m/s]; `side` toward the turn's far side, `back` behind the site along the way in
const DOWN_KEYS = [
  [0, [-41, 204, 525], [-6, -50, 120]],
  [1.25, [-30, 144, 375], [8, -48, 122]],
  [2.75, [-17, 72, 185], [10, -40, 122]],
  [4.25, [-3, 28, 45], [4, -21, 58]],
  [5.15, [-0.5, 10, 5], [1, -3, 20]],
  [5.75, [0, 7, 0], [0, -1.5, 0]],
];

export function landWorld(landing, groundAt, rnd, { water = null, scale = 1, view = {}, site: held = null, way: wayHeld = null } = {}) {
  const L = ARRIVE_IN.land;
  const off = (rnd(3) * 2 - 1) * ARRIVE_IN.crash.off;
  const way0 = landing.yaw + off;
  const dist = mix(L.aim[0], L.aim[1], rnd(4));
  const aim = [landing.start[0] + ahead(way0)[0] * dist, landing.start[1] + ahead(way0)[2] * dist];
  const site = held ?? landSpot(groundAt, aim, { water });
  if (!site) return null;
  const gy = groundAt(site.x, site.z);
  const sgn = rnd(7) < 0.5 ? -1 : 1;
  const turn = sgn * mix(L.turn[0], L.turn[1], rnd(8));
  const LIFT = FALCON.lift * scale;
  const { back = 19, up = 5, fov = 62, rest = 2.5 } = view;
  const MIDDLE = FALCON.middle * scale;
  const ground = (x, z) => {
    const h = groundAt(x, z);
    return finite(h) ? h : (water?.level ?? 0);
  };
  const worldAlong = (way) => {
    const f = ahead(way);
    const right = [-f[2], 0, f[0]];
    const S = [site.x, gy, site.z];
    const pos = ([s, u, b]) => add(add(add(S, right, s * sgn), [0, 1, 0], u), f, -b);
    const vel = ([s, u, a]) => add(add([0, 0, 0], right, s * sgn), add([0, u, 0], f, a));
    const fin = way + turn;
    const keys = DOWN_KEYS.map(([t, p, v]) => ({ t, at: pos(p), v: vel(v) }));
    keys[3] = { ...keys[3], heading: way - 0.07 * sgn, pitch: -0.28 };
    keys[4] = { ...keys[4], heading: way + 0.45 * turn, pitch: -0.05 };
    keys[5] = { ...keys[5], heading: fin - 0.29 * turn, pitch: 0.04, bank: 0, throttle: 0.5 };
    const at = add(S, [0, 1, 0], LIFT);
    keys.push({ t: L.down, at, v: [0, 0, 0], heading: fin, pitch: 0, bank: 0, throttle: 0.2 }, { t: 12, at, v: [0, 0, 0], heading: fin, pitch: 0, bank: 0, throttle: 0 });
    return {
      ground,
      scale,
      // (you are in the ship: the flight's own view of it parked, behind it and over it)
      stand: (r) => {
        const b = [Math.sin(fin), 0, Math.cos(fin)];
        const mid = [r[0], r[1] + rest + MIDDLE * 0.3, r[2]];
        return { walker: { at: [r[0] - Math.cos(fin) * 12 * scale, r[2] + Math.sin(fin) * 12 * scale], yaw: fin }, end: { at: add(add(mid, b, back), [0, 1, 0], up), look: mid, fov } };
      },
      smooth: {
        keys,
        down: L.down,
        gear: [5.0, 0.9],
        pad: gy,
        camera: () => ({
          back: (t) => 40 + 0.5 * t,
          up: (t) => 10 + 0.6 * t,
          side: (t) => 4 + 2.5 * t,
          w: (t) => mix(5, 2.6, smooth01(t / 6)),
          watch: { at: 6.2, spot: pos([28, 7, 25]), w: 0.9 },
          fov: 52,
        }),
      },
      smoke: scale,
    };
  };
  // (the way in tried along the dive's, then off it either way, till its approach keeps clear of the ground)
  const tries = wayHeld != null ? [wayHeld] : L.tries.map((d) => way0 + d);
  for (const way of tries) {
    const world = worldAlong(way);
    const land = makeLanding(world);
    const plan = land.landingPlan('smooth');
    if (!plan) continue;
    let ok = true;
    for (let i = 0; i < plan.ship.length && i * plan.step <= L.low; i++) {
      const q = plan.ship[i];
      const g = groundAt(q.at[0], q.at[2]);
      if (finite(g) && q.at[1] < g + L.clear) {
        ok = false;
        break;
      }
    }
    if (ok) return { site: [site.x, site.z], way, land, plan };
  }
  return null;
}

function landArrival(landing, groundAt, rnd, opts) {
  const made = landWorld(landing, groundAt, rnd, opts);
  if (!made) return null;
  const lift = opts.view?.rest ?? 2.5;
  const { land, plan } = made;
  const rest = poseOf(plan.rest, lift);
  const end = { phase: 'down', ship: { ...rest, pitch: 0, roll: 0, speed: 0 } };
  const beat = (t) => (t < 1.2 ? 'out' : t < DOWN_KEYS[3][0] ? 'descent' : t < DOWN_KEYS[5][0] ? 'hover' : t < plan.still ? 'set' : t < plan.T ? 'rest' : 'down');
  const at = (t) => {
    if (t >= plan.T) return { ship: end.ship, camera: plan.camera[plan.camera.length - 1], beat: 'down' };
    const now = land.landingAt(plan, Math.max(0, t));
    const h = plan.step;
    const vy = t > h ? (land.landingAt(plan, t + h).ship.at[1] - land.landingAt(plan, t - h).ship.at[1]) / (2 * h) : 0;
    return { ship: { ...poseOf(now.ship, lift), vy }, camera: now.camera, beat: beat(t) };
  };
  return { kind: 'land', T: plan.T, still: plan.still, at, end, landing: land, plan, hit: made.site, way: made.way };
}

export function arrivalOf({ outcome, landing, spec, groundAt, water = spec?.water ?? null, scale = 1, view = {}, reduced = false, strike = null, way: wayHeld = null, ends = ARRIVE_IN.smooth.ends } = {}) {
  if (!landing?.start || !finite(landing.yaw) || typeof groundAt !== 'function') return null;
  if (outcome !== 'smooth' && outcome !== 'crash') return null;
  const rnd = seedOf(spec, landing.start);
  const flown = (low) => {
    if (reduced) return null; // (calmed: the flight starts where it always has)
    const p = smoothPath(landing, groundAt, rnd, { water, low });
    const end = { phase: 'fly', ship: p.at(p.T) };
    // (a skim with no clear low path at either height flies the smooth one: kind 'smooth')
    return { kind: p.low != null ? 'skim' : 'smooth', T: p.T, still: p.low, over: p.over, at: (t) => ({ ship: p.at(t), camera: null, beat: p.beat(t) }), end, landing: null, plan: null, hit: null };
  };
  if (outcome === 'smooth') {
    // (a calm dive set down, where a site is in reach; else, or with `ends` 'fly', flown on)
    const set = ends === 'land' ? landArrival(landing, groundAt, rnd, { water, scale, view, site: strike ? { x: strike[0], z: strike[1] } : null, way: strike ? (wayHeld ?? null) : null }) : null;
    if (!set) return flown(false);
    // (calmed: set down already, parked)
    return reduced ? { ...set, T: 0, at: () => ({ ship: set.end.ship, camera: null, beat: 'down' }) } : set;
  }
  const crash = crashArrival(landing, groundAt, rnd, { water, scale, view, strike });
  if (!crash) return flown(true);
  if (!reduced) return crash;
  // (calmed: no fall; the wreck where it came to rest, already smoking)
  return { ...crash, T: 0, at: () => ({ ship: crash.end.ship, camera: null, beat: 'down' }) };
}

// the ground a crash clears of clutter for the visit (../groundCore.js's clear): the hull's width along
// its plough, strike to rest, and round the wreck where it rests, so it comes to rest in the open, not
// inside a tree's crown or a rock (seen on Biadi's pines), and the chase sees it
export const CLEARING = { every: 30, plough: 3, rest: 6 }; // m: a capsule's length at most; past the hull's half-width; past its reach
export function clearingOf(arrival) {
  if ((arrival?.kind !== 'crash' && arrival?.kind !== 'land') || !arrival.landing || !arrival.plan) return [];
  const pts = arrival.landing.scarOf(arrival.plan).map((p) => [p.at[0], p.at[2]]);
  const rest = arrival.plan.rest.at;
  const line = [[arrival.hit[0], arrival.hit[1]], ...pts, [rest[0], rest[2]]];
  const shapes = [];
  const r = arrival.landing.SPAN + CLEARING.plough;
  let a = line[0];
  for (let i = 1; i < line.length; i++) {
    const b = line[i];
    const last = i === line.length - 1;
    if (last || Math.hypot(b[0] - a[0], b[1] - a[1]) >= CLEARING.every) {
      if (b[0] !== a[0] || b[1] !== a[1]) shapes.push({ a, b, r });
      a = b;
    }
  }
  shapes.push({ a: [rest[0], rest[2]], r: arrival.landing.LONG + CLEARING.rest });
  return shapes;
}

