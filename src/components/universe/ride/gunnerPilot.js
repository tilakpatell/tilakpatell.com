// The pilot who flies for you while you are on his guns alone (Han in the
// Falcon; whoever the pair's pilot is in another ship of two: pairs.js), as
// plain rules: pure, seeded by the caller's `rand`, no three.js. ride.js
// steps the ship the seat rides with it while no human holds the stick.
//
// A fighter pilot points his nose at what he wants dead. A pilot for a gunner
// does the other thing: he puts it off the nose, in the turret's arc, where
// the sight moves slowly. Each seat's arc says which side of the hull its gun
// looks out of (turret.js's MOUNTS: the Falcon's well over the hull, the
// cruiser's under it), so the trick is a banked turn round the target with that
// side toward it: in a coordinated turn the inside of the turn is "up", so what
// is at the turn's middle sits on the beam, square in a gun over the hull's arc;
// for a gun under it, he rolls the belly to it.
//
// What he does is chosen as the hunters choose (lib/ai/utility.js's pick,
// with its momentum), at a pilot's reaction time (`PILOT.react`), never per
// frame:
//   hunt    nothing near: cruise and weave (never still); the scene sends a pack
//   close   the nearest beyond the gun's reach: lead pursuit at boost
//   present inside it: the gunner's circle, banked onto it, its speed matched
//   break   one closing on the tail (rideRules.js's behindOf) or a hit just
//           now: the hardest turn into it, rolled so it comes up into the arc
//   extend  shields low and a foe close: straight out at boost, then round
// and in `close` and `present`, a guard against overshooting (easing off and
// turning off the line when the pass is under `PILOT.pass` seconds away).
//
// He flies the visitor's own ship on its own limits (ship.js's SHIP: its turn,
// less at boost, its acceleration and brake, cruise to boost): skill is when
// and where he turns, never a quicker ship. He never aims and never fires.
//
//   createGunnerPilot() → st (his state, kept by the caller)
//   stepGunnerPilot(st, ship, { foes, threat, shield, hit, rand, arc, reduced }, dt) → st:
//     ship ({ x, y, z, heading, pitch, bank, speed, vy }) moved, in place;
//     foes [{ id, at: { x, y, z }, vel }], threat behindOf's (or null),
//     shield 0…100, hit true on the frame a shot struck the ship, arc the seat's
//     (turret.js's MOUNTS[kind].arc: which side he rolls to the target), reduced
//     motion reduced (his bank and roll at PILOT.calm of theirs: a break flown flatter)
//   turretSide(arc) → 1 (the gun over the hull) or −1 (under it)
//   inArc(ship, at, arc) → whether `at` is in the turret's arc (turret.js's)
//   PILOT: his numbers

import { consider, curve, pick } from '../../../lib/ai/utility';
import { turnToward } from '../hunterRules';
import { SHIP } from '../ship';
import { toWorld } from './rideRules';

export const PILOT = Object.freeze({
  react: 0.3, // seconds between his choices (a pilot's reaction, not a frame's)
  reach: 40, // inside this he presents: the bolt's reach with room (targeting.js's AIM: 60 × 0.85)
  far: 120, // past this there's nothing near: he hunts
  ring: [14, 24], // the gunner's circle: how far off it he turns round it
  orbit: 2.5, // map units a second across its line on the circle (at 18 its sight moves ~0.14 rad/s: tuned by the hunter duel, gunnerPilot.test.js)
  pull: 0.6, // how hard he closes or opens to the ring, of the error a second
  pass: 1.2, // seconds to the pass under which he's overshooting
  breakFor: [0.6, 1], // seconds a break lasts (long enough to spoil its run, short enough to bring it round to the guns)
  extendFor: [3, 4], // seconds out before he comes round
  low: 35, // shields under this, with a foe close, he extends
  close: 25, // a foe this close counts for extending
  bank: 1.3, // radians he rolls at most
  roll: 1.2, // radians a second he rolls, at most (about 69° a second: the gunner's eyes, not the ship's limit)
  calm: 0.5, // with motion reduced: of his bank and his roll (a break flown flatter)
  sight: 25, // degrees a second the target may cross the sight in `present`, at most, on the median (the gunner's eyes)
  weave: [0.35, 0.4], // hunting: how fast (rad/s) and how wide (rad) he weaves
  pitch: 1.2, // radians up or down his nose keeps within
});

const between = (rand, [a, b]) => a + rand() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a, fb = [0, 0, -1]) => {
  const l = len(a);
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [...fb];
};
const velOf = (f) => [f.vel?.x ?? 0, f.vel?.y ?? 0, f.vel?.z ?? 0];

// the nose, the way ship.js points it (targeting.js's nose)
export const noseOf = (s) => {
  const c = Math.cos(s.pitch || 0);
  return [-Math.sin(s.heading || 0) * c, Math.sin(s.pitch || 0), -Math.cos(s.heading || 0) * c];
};

// whether `at` is in the arc (turret.js's arc: yaw null all round, pitch [lo, hi] off the ship's own plane)
export function inArc(ship, at, arc) {
  const d = sub(at, ship);
  const l = len(d);
  if (!(l > 0)) return false;
  const up = toWorld([0, 1, 0], ship);
  const n = noseOf(ship);
  const side = toWorld([1, 0, 0], ship);
  const el = Math.asin(clamp(dot(d, up) / l, -1, 1));
  const [lo, hi] = arc?.pitch ?? [-Math.PI / 2, Math.PI / 2];
  if (el < lo || el > hi) return false;
  if (!arc?.yaw) return true;
  const yaw = Math.atan2(dot(d, side), dot(d, n));
  return yaw >= arc.yaw[0] && yaw <= arc.yaw[1];
}

// which side of the hull the turret looks out of: 1 over it, −1 under it (turret.js's arc, its pitch's middle)
export const turretSide = (arc) => ((arc?.pitch ? arc.pitch[0] + arc.pitch[1] : 1) >= 0 ? 1 : -1);

export function createGunnerPilot() {
  return { mode: 'hunt', since: 0, think: 0, hold: 0, side: 1, foe: null, t: 0, scores: null };
}

// what he weighs at each choice (ctx: { d, threat, shield, hit })
const MODES = [
  { id: 'hunt', weight: 1, considerations: [(c) => consider(c.d, [PILOT.far - 20, PILOT.far + 20])] },
  { id: 'close', weight: 1, considerations: [(c) => consider(c.d, [PILOT.reach - 8, PILOT.reach + 8]), (c) => consider(c.d, [PILOT.far - 20, PILOT.far + 20], curve.inverse)] },
  { id: 'present', weight: 1.1, considerations: [(c) => consider(c.d, [PILOT.reach - 4, PILOT.reach + 8], curve.inverse)] },
  // (one on the tail that the gun already sees is the gunner's shot, not a reason to turn away: he breaks only for one it can't)
  { id: 'break', weight: 2, considerations: [(c) => ((c.threat && !c.threatSeen) || (c.hit && !c.nearSeen) ? 1 : 0)] },
  { id: 'extend', weight: 1.6, considerations: [(c) => consider(c.shield, [PILOT.low - 15, PILOT.low], curve.inverse), (c) => consider(c.d, [PILOT.close - 5, PILOT.close + 5], curve.inverse), (c) => (c.extended > 8 ? 1 : 0)] },
];

function nearest(foes, ship) {
  let best = null;
  let bd = Infinity;
  for (const f of foes ?? []) {
    if (!f?.at) continue;
    const d = Math.hypot(f.at.x - ship.x, f.at.y - ship.y, f.at.z - ship.z);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  return best ? { foe: best, d: bd } : { foe: null, d: Infinity };
}

function choose(st, ship, ctx, rand) {
  const near = nearest(ctx.foes, ship);
  const c = { d: near.d, threat: Boolean(ctx.threat), threatSeen: Boolean(ctx.threat && inArc(ship, ctx.threat.target.at, ctx.arc)), nearSeen: Boolean(near.foe && inArc(ship, near.foe.at, ctx.arc)), hit: Boolean(st.hitAt !== null && st.t - st.hitAt < 0.6), shield: ctx.shield ?? 100, extended: st.t - (st.extendedAt ?? -Infinity) };
  const p = pick(MODES, c, { current: st.mode, momentum: 0.2 });
  const was = st.mode;
  st.scores = p?.scores ?? null;
  st.mode = p?.id ?? 'hunt';
  // (the one on the tail first, in a break or not: it's the one shooting)
  st.foe = ctx.threat ? ctx.threat.target : near.foe;
  if (st.mode !== was) {
    st.since = 0;
    if (st.mode === 'break') st.hold = between(rand, PILOT.breakFor);
    if (st.mode === 'extend') {
      st.hold = between(rand, PILOT.extendFor);
      st.extendedAt = st.t;
    }
    // (which way round he circles: the way he's already turning, else a coin)
    if (st.mode === 'present') st.side = rand() < 0.5 ? -1 : 1;
  }
}

// where he wants to go, how fast, and which way his top should face (null: into the turn)
function want(st, ship) {
  const n = noseOf(ship);
  const f = st.foe;
  const top = SHIP.boost;
  if (st.mode === 'hunt' || !f) {
    // a slow weave about the way he was going, the nose easing level
    const [rate, wide] = PILOT.weave;
    const h = (ship.heading || 0) + Math.sin(st.t * rate * 2 * Math.PI) * wide * 0.5;
    const pt = -(ship.pitch || 0) * 0.5;
    return { dir: [-Math.sin(h) * Math.cos(pt), Math.sin(pt), -Math.cos(h) * Math.cos(pt)], speed: SHIP.cruise * 1.5, up: null };
  }
  const r = sub(f.at, ship);
  const d = len(r) || 1e-6;
  const rh = [r[0] / d, r[1] / d, r[2] / d];
  const v = velOf(f);
  if (st.mode === 'close') {
    // lead pursuit: where it will be by the time he's there
    const tgo = d / (top + 1e-6);
    const lead = [r[0] + v[0] * tgo, r[1] + v[1] * tgo, r[2] + v[2] * tgo];
    return { dir: unit(lead, n), speed: top, up: null };
  }
  if (st.mode === 'extend') {
    // away from it, at boost, a little off the straight line so he's no sitting shot
    const jink = Math.sin(st.t * 2.3) * 0.25;
    const away = unit([-rh[0] + n[0] * 0.5, -rh[1] * 0.3 + jink * 0.3, -rh[2] + n[2] * 0.5], n);
    return { dir: away, speed: top, up: null };
  }
  if (st.mode === 'break') {
    // hard into it: the side it's on, across its line, its bearing rolled overhead
    const perp = unit([rh[0] - n[0] * dot(rh, n), rh[1] - n[1] * dot(rh, n), rh[2] - n[2] * dot(rh, n)], toWorld([1, 0, 0], ship));
    return { dir: unit([n[0] * 0.2 + perp[0], n[1] * 0.2 + perp[1], n[2] * 0.2 + perp[2]], n), speed: SHIP.cruise * 1.6, up: rh };
  }
  // present: round it on the ring, its speed matched, its bearing overhead
  let axis = cross(r, n);
  if (len(axis) < 1e-3 * d) axis = [0, st.side, 0];
  axis = unit(axis, [0, 1, 0]);
  const tan = unit(cross(axis, rh), n);
  const [lo, hi] = PILOT.ring;
  const mid = (lo + hi) / 2;
  const err = d < lo ? d - lo : d > hi ? d - hi : (d - mid) * 0.2;
  const w = [v[0] + tan[0] * PILOT.orbit + rh[0] * err * PILOT.pull * 2, v[1] + tan[1] * PILOT.orbit + rh[1] * err * PILOT.pull * 2, v[2] + tan[2] * PILOT.orbit + rh[2] * err * PILOT.pull * 2];
  let speed = clamp(len(w), SHIP.cruise, top);
  // the overshoot guard: closing so fast the pass is near, he eases off and turns off the line
  const closing = -dot([v[0] - n[0] * (ship.speed || 0), v[1] - n[1] * (ship.speed || 0), v[2] - n[2] * (ship.speed || 0)], rh);
  if (closing > 0 && d / closing < PILOT.pass) {
    speed = SHIP.cruise;
    return { dir: unit([w[0] + tan[0] * 4, w[1] + tan[1] * 4, w[2] + tan[2] * 4], n), speed, up: rh };
  }
  return { dir: unit(w, n), speed, up: rh };
}

export function stepGunnerPilot(st, ship, ctx = {}, dt = 0) {
  if (!(dt > 0)) return st;
  const rand = ctx.rand ?? Math.random;
  st.t += dt;
  st.since += dt;
  if (st.hitAt === undefined) st.hitAt = null;
  if (ctx.hit) st.hitAt = st.t;
  // (a held move runs its time; otherwise he thinks again at his reaction time)
  if (st.hold > 0) st.hold -= dt;
  st.think -= dt;
  if (st.think <= 0 && st.hold <= 0) {
    st.think = PILOT.react;
    choose(st, ship, ctx, rand);
  } else if (st.foe) {
    // (the foe he's on, as it is now: the same one, moved)
    st.foe = (ctx.foes ?? []).find((f) => f.id === st.foe.id) ?? (ctx.threat?.target?.id === st.foe.id ? ctx.threat.target : null);
  }
  const w = want(st, ship);
  // the nose: toward what he wants at the ship's own turn rate (less at boost, as yours)
  const s0 = Math.max(0, ship.speed || 0);
  const fast = clamp((s0 - SHIP.cruise) / (SHIP.boost - SHIP.cruise), 0, 1);
  const rate = SHIP.turn * (1 - (1 - SHIP.turnFast) * fast);
  const n = noseOf(ship);
  const h0 = ship.heading || 0;
  const dir = [...n];
  turnToward(dir, w.dir, rate * dt, st.side);
  const p = clamp(Math.asin(clamp(dir[1], -1, 1)), -PILOT.pitch, PILOT.pitch);
  ship.pitch = p;
  ship.heading = Math.atan2(-dir[0], -dir[2]);
  // the throttle: up at its acceleration, down at its brake
  const ds = w.speed - s0;
  ship.speed = s0 + clamp(ds, -SHIP.brake * dt, SHIP.accel * dt);
  const nn = noseOf(ship);
  ship.x += nn[0] * ship.speed * dt;
  ship.y += nn[1] * ship.speed * dt;
  ship.z += nn[2] * ship.speed * dt;
  ship.vy = nn[1] * ship.speed;
  // the roll: his top toward the foe (the gunner's), else into the turn
  let bankWant;
  if (w.up) {
    const level = { heading: ship.heading, pitch: ship.pitch, bank: 0 };
    const right = toWorld([1, 0, 0], level);
    const up = toWorld([0, 1, 0], level);
    // (the turret's side of the ship toward it: its top for a gun over the hull, its belly for one under)
    const k = turretSide(ctx.arc);
    bankWant = Math.atan2(k * dot(w.up, right), k * dot(w.up, up));
  } else {
    let dh = ship.heading - h0;
    if (dh > Math.PI) dh -= 2 * Math.PI;
    if (dh < -Math.PI) dh += 2 * Math.PI;
    bankWant = -(dh / dt) * 0.45; // (heading grows turning left; a left turn rolls left)
  }
  const calm = ctx.reduced ? PILOT.calm : 1;
  bankWant = clamp(bankWant, -PILOT.bank * calm, PILOT.bank * calm);
  const b0 = ship.bank || 0;
  ship.bank = b0 + clamp(bankWant - b0, -PILOT.roll * calm * dt, PILOT.roll * calm * dt);
  ship.rate = 0;
  ship.tipRate = 0;
  return st;
}
