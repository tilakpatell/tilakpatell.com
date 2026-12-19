// Targeting, for the ship on the universe map: which hunter the guns are
// locked on, where to shoot to hit it, how much a shot is helped onto it,
// whether a shot touched it, and where a thing off the edge of the screen is
// pointed to from. Pure (no three.js), so it's tested in Node; scene.js
// reads the ship, the hunters and the camera and draws the brackets
// (UniverseMap.jsx's HUD).
//
// A lock picks itself up: the hunter nearest the nose, within AIM.cone and
// AIM.range (one coming at you counts as nearer), and holds while it stays
// within the wider AIM.hold (a dogfight swings about), dropping once it's
// been outside that for AIM.lose seconds (AIM.loseManual for one picked by
// hand: T, Shift+T or a tap, however far it has gone). When its target goes down the guns move
// straight on to the next one inside the hold, so a fight flows; with nothing
// ahead to pick up they take the nearest one after you, wherever it is, and
// keep it while it stays after you and in range; and a lock
// the guns picked themselves gives way when its target has sat wide of the
// nose (outside the pick-up cone) or out of the bolts' reach for AIM.swap
// seconds while another is squarely ahead: they don't stay on one flying
// off while the next comes down your throat. (One picked by hand never
// gives way like that.) The lead
// point is where a bolt fired now meets the target, allowing for its speed
// and the bolt's (the bolts are quick, well over twice the fastest hunter,
// so the lead stays a modest angle off); the pip sits there, and a shot
// within AIM.assist of it bends onto it (so the guns feel like a fighter's,
// not a pea shooter), with the help fading to nothing by AIM.assistEdge,
// a little more forgiving up and down than side to side, all of it scaled
// by the visitor's aim-assist setting. A hit is tested over the whole frame
// with both the bolt and the target moving (sweptHit), so nothing fast
// slips between two frames.
//
// And the nose follows the lock (trackNudge): with a lead point inside
// AIM.trackCone, the stick gets a nudge toward it, at most AIM.trackMax of
// full stick, growing with the angle off (AIM.trackGain), fading to nothing
// at the cone's edge, in the ship's own frame (a target above a ship rolled
// on its side is a turn), and giving way to the pilot's own stick as far as
// it pushes the other way at all; the visitor's lock-tracking setting
// scales it.
// The fighters' pace is hunterRules.js's (they fly the fight at a little
// over your speed), so between the two a fight can be followed.
//
// Points are { x, y, z } (the ship, a Vector3) or [x, y, z] (the map's
// places), in the map's own space.

import { conj, fromAngles, rotate } from '../../flight/orient';

export const AIM = {
  range: 60, // map units: nothing further out can be locked
  converge: 40, // map units out along the nose where the guns meet, and where the HUD draws the gun line's mark: the middle of a fight's ranges, inside a bolt's reach (bolt × life)
  cone: 0.5, // radians off the nose to pick a target up (about 29°)
  hold: 1.05, // radians: a lock holds out to here (about 60°)
  lose: 2, // seconds outside the hold cone (or out of range) before it drops
  loseManual: 4, // the same, for a lock picked by hand
  swap: 0.8, // seconds a lock the guns picked may sit wide of the nose, or out of reach, before they take another that's squarely ahead
  trackCone: 0.7, // radians off the nose within which the nose follows the lock (about 40°)
  trackGain: 3, // how quickly the nudge grows with the angle off (full at a third of a radian)
  trackMax: 0.5, // of full stick, at most: the pilot's own stick always wins
  trackDead: 0.02, // a push the other way smaller than this is a resting hand, not a push
  threat: 0.25, // how much nearer the nose one coming at you counts (of the pick-up score)
  neutral: 0.6, // how much further from the nose a neutral counts (a rock, a pack after someone else): a foe first
  assist: 0.14, // radians: inside this, a shot bends fully onto the lead point (about 8°)
  assistEdge: 0.36, // radians: beyond this, no help at all
  vertical: 1.3, // how much more forgiving the help is up and down
  bolt: 60, // a bolt's own speed, over the ship's (scene.js adds the ship's)
  life: 0.85, // seconds a bolt flies
  gateFull: 0.4, // of full stick: a push toward the lead this hard gets all of a gated nudge, a lighter one less
  gatedMax: 0.12, // max gentle stick assist for pad/touch gated tracking (prevents 2.25× whiplash)
};

// The help by the hand that aims (the living cast's lane B, 2026-12-13; the
// design's table). The cones above bent a shot fully inside 8° and steered
// the nose with no hand on the stick, the same for a mouse as for a thumb,
// so a pilot who held the trigger and never steered won every fight. A pad
// more than a mouse, touch more again, with its tap-to-pick. A mouse now gets
// a gated nudge and a slightly wider bend (the owner's ask, #3001 comment
// 7819759367, 2026-12-17); the nudge stays gated (trackNudge's `gate`),
// because it amplifies the pilot's own push toward the lead and never aims
// for one. All of it fades past the guns' effective reach (REACH), and none
// of it works on a lock that is slipping (its target out of the hold).
// The flight menu's setting scales each as before: these are what 1 means.
export const ASSIST_BY = {
  mouse: { assist: 0.02, edge: 0.045, nudge: false, friction: false },
  pad: { assist: 0.052, edge: 0.115, nudge: true, friction: true },
  touch: { assist: 0.087, edge: 0.175, nudge: true, friction: true },
};
// The same help measured in the target itself (the space combat design, §3.5): a cone that was one width for a
// fighter filling the sight and for a dot at the bolts' reach gave a mouse 0.7° onto a TIE 2.5° across at the range
// the fight is flown (a bot's first hit by mouse came at 7.2 s, by touch at 2.1 s). Here the cone is the target's
// own apparent radius (half its length, at its distance) so many times over, plus the hand's floor: all the bend
// inside `full` radii and the floor, none past `edge` radii and twice the floor. The floors are set so that at 20
// units a fighter is hot where ASSIST_BY had it hot and not where it had it not (scripts/fight-aim-check.mjs's
// angles: a mouse 0.5° and not 3°, a pad 2.5° and not 7°, touch 4.5° and not 11°); nearer, a mouse's and a pad's
// are more. Pad's floor (0.042) and radii (1.6 / 3.2, matching the design's §3.5) keep a true-scale TIE
// (mapLength('tie') = 0.1955) at 20 units at 2.85° / 5.71°, matching the 2.80° / 5.78° it had when oversized.
export const HELP_BY = {
  mouse: { floor: 0.016, full: 1.35, edge: 2.5, nudge: false, friction: false },
  pad: { floor: 0.042, full: 1.6, edge: 3.2, nudge: true, friction: true },
  touch: { floor: 0.087, full: 0, edge: 0, nudge: true, friction: true }, // (a thumb keeps the cone it had, 5° and none by 10°: it was the best served already, and a wider one near lets a pilot who never steers win, scripts/ai-e2e/fight-bench.test.mjs)
};
// the hand's cone onto a target `size` long, `dist` away: { assist, edge, nudge, friction }, as ASSIST_BY's rows (into `out`)
export function helpCone(hand, size, dist, out = { assist: 0, edge: 0, nudge: false, friction: false }) {
  const h = Object.hasOwn(HELP_BY, hand) ? HELP_BY[hand] : HELP_BY.mouse;
  const r = size > 0 && dist > 1e-6 ? Math.atan2(size / 2, dist) : 0;
  out.assist = h.full * r + h.floor;
  out.edge = h.edge * r + 2 * h.floor;
  out.nudge = h.nudge;
  out.friction = h.friction;
  return out;
}
// which of them is aiming: a controller while one flies the ship (lib/padInUse.js), else touch
// where the screen's main pointer is a finger, else a mouse (a trackpad and the keys fly as one)
export const aimHand = ({ pad = false, coarse = false } = {}) => (pad ? 'pad' : coarse ? 'touch' : 'mouse');
// map units: all the help inside `full`, none past `none` (the blaster's bolt reaches about 54)
export const REACH = { full: 34, none: 50 };
export function helpAt(dist, reach = REACH) {
  return clamp((reach.none - dist) / (reach.none - reach.full), 0, 1);
}
// The stick's own turn and climb are scaled down near the lead, to `least` of themselves on it, back to all of
// themselves at `reach` times the hand's help edge (slower aim near the mark, as dogfighting games have it; it
// Subtle stick damping near the lead for pad/touch only (`friction` in HELP_BY and ASSIST_BY):
// mouse stays 1.0 (zero drag/slowdown) so pointer steering remains 100% sovereign.
export const FRICTION = { least: 0.82, reach: 2.5 };

const X = (p) => (Array.isArray(p) ? p[0] : p.x);
const Y = (p) => (Array.isArray(p) ? p[1] : p.y);
const Z = (p) => (Array.isArray(p) ? p[2] : p.z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const len = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); // (not Math.hypot: it makes garbage, and this runs every frame)
const unit = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const angleBetween = (a, b) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));

// the way the ship's nose points: along its heading (0 is −z, growing
// turning left), tipped by its pitch (into `out`, given one: the HUD's, kept)
export function nose(s, out = [0, 0, 0]) {
  const p = s.pitch || 0;
  const level = Math.cos(p);
  out[0] = -Math.sin(s.heading) * level;
  out[1] = Math.sin(p);
  out[2] = -Math.cos(s.heading) * level;
  return out;
}

// Where the guns meet: `reach` out along the nose from the ship's middle. The
// HUD's mark is drawn there (runtime/hud/flight/frame.js's `reach`) and every
// muzzle fires through it (convergeFrom), so from behind the ship or from its
// seat, the mark is over what a bolt reaches at a fight's range, not over a
// point a few lengths off the nose that the camera sees from another side.
export function aimPoint(s, reach = AIM.converge, out = [0, 0, 0]) {
  nose(s, out);
  out[0] = (s.x || 0) + out[0] * reach;
  out[1] = (s.y || 0) + out[1] * reach;
  out[2] = (s.z || 0) + out[2] * reach;
  return out;
}

// a bolt's way from a muzzle (a point, either shape) through the ship's aim point, as a unit vector
export function convergeFrom(muzzle, s, reach = AIM.converge, out = [0, 0, 0]) {
  aimPoint(s, reach, out);
  out[0] -= X(muzzle);
  out[1] -= Y(muzzle);
  out[2] -= Z(muzzle);
  const len = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]) || 1;
  out[0] /= len;
  out[1] /= len;
  out[2] /= len;
  return out;
}

// the direction from the ship to a point, as a unit vector
export const dirTo = (s, p) => unit([X(p) - s.x, Y(p) - s.y, Z(p) - s.z]);

// how far a point is from the ship, and how far off its nose (radians)
export function bearing(s, p) {
  const d = [X(p) - s.x, Y(p) - s.y, Z(p) - s.z];
  const dist = len(d);
  if (dist < 1e-6) return { dist, off: 0 };
  return { dist, off: angleBetween(nose(s), [d[0] / dist, d[1] / dist, d[2] / dist]) };
}

// The lock, one step on: `lock` is { id, out, manual?, wide? } (out: seconds
// its target has been outside the hold cone; manual: picked by hand; wide:
// seconds it's been held but outside the pick-up cone or out of reach) or null;
// `candidates` are { id, at, vel, size, threat?, after?, side? } (hunters.targets; threat
// 0 to 1, how much it's coming at you; after, of a pack that hunts you; side, sideOf's: a friend is never
// picked up nor cycled to, only kept once a hand has picked it, a tap). Returns the new lock, or null. With
// `cycle` (true or 1, or −1 the other way), moves on to the next candidate (or
// 'threat': to what's on you, onYou, locked as by hand; the lock as it was with none)
// round the nose (nearest the nose first); with `ring` too (an array of ids
// the caller keeps from press to press), round that instead, updated in place:
// what's no longer held drops out, what's newly held joins the end (nearest
// the nose first), and the rest keep their order, so the nose following the
// lock between presses doesn't turn the next press back.
// A target's side to you (lane 2, slice 3): 'foe', 'friend' or 'neutral', as the scene's lists mark it
// (`side`); a foe when it says nothing, as every target was before
export const SIDES = Object.freeze(['foe', 'friend', 'neutral']);
export const sideOf = (c) => (c?.side === 'friend' || c?.side === 'neutral' ? c.side : 'foe');

export function track(s, candidates, lock, dt, { cycle = false, ring = null, range = AIM.range, cone = AIM.cone, hold = AIM.hold } = {}) {
  // (what's on you: a hold of the target key, the pad's RB or the touch Target button)
  if (cycle === 'threat') {
    const on = onYou(s, candidates);
    if (on) return { id: on.id, out: 0, manual: true };
    cycle = false;
  }
  const seen = look(s, candidates, lock, range);
  const current = lock ? find(seen, lock.id) : null;
  if (cycle && seen.length && ring) {
    let w = 0;
    for (let r = 0; r < ring.length; r++) if (seen.some((e) => e.c.id === ring[r] && held(e, hold, range))) ring[w++] = ring[r];
    ring.length = w;
    for (const e of seen) if (held(e, hold, range) && sideOf(e.c) !== 'friend' && !ring.includes(e.c.id)) ring.push(e.c.id);
    if (ring.length) {
      const i = current ? ring.indexOf(lock.id) : -1;
      const step = cycle === -1 ? -1 : 1;
      const id = ring[(((i < 0 && step < 0 ? 0 : i) + step) % ring.length + ring.length) % ring.length];
      return { id, out: 0, manual: true };
    }
  } else if (cycle && seen.length) {
    const ring = seen.filter((e) => held(e, hold, range) && sideOf(e.c) !== 'friend');
    if (ring.length) {
      const i = current ? ring.findIndex((e) => e.c.id === lock.id) : -1;
      const step = cycle === -1 ? -1 : 1;
      const next = ring[(((i < 0 && step < 0 ? 0 : i) + step) % ring.length + ring.length) % ring.length];
      return { id: next.c.id, out: 0, manual: true };
    }
  }
  if (current) {
    // (one the guns picked that is on you is kept wherever it goes, inside the look's range: it is the fight)
    if (held(current, hold, range) || (!lock.manual && pressing(current, range))) {
      if (lock.manual) return keep(lock, 0);
      // held, but wide of the nose or out of reach: after a moment of that,
      // the guns take one that's squarely ahead, if there is one
      const astray = current.off > cone || current.dist > range;
      if (!astray) return keep(lock, 0);
      const wide = (lock.wide || 0) + dt;
      const next = wide >= AIM.swap ? pick(seen, cone, current, range, cone) : null;
      return next ? { id: next.c.id, out: 0 } : { id: lock.id, out: 0, wide };
    }
    // slipping away: a moment's grace before it lets go
    const out = lock.out + dt;
    if (out < (lock.manual ? AIM.loseManual : AIM.lose)) return keep(lock, out);
  }
  // a fresh one. Its target just gone (shot down), the guns look as wide as
  // the hold for the next, so the fight goes on
  const best = pick(seen, lock && !current ? hold : cone, null, range, cone) ?? pressingNearest(seen, range);
  return best ? { id: best.c.id, out: 0 } : null;
}

// one after you, a foe, inside the look's range, wherever it is round the ship
// (`after`: of a pack that hunts you, swinging out to come in again as much as on its run; `threat`, on its run now)
const pressing = (e, range = AIM.range) => (e.c.threat > 0 || e.c.after === true) && sideOf(e.c) === 'foe' && e.dist <= range * 1.3;
// The sight is never empty while something is on you (the space combat design, §3.2): with nothing to pick up
// ahead, the guns take the nearest one after you, as their own pick, so the arrow at the edge points at the
// fight and the nose has somewhere to go. (A bot's fights on main had nothing locked for 15% to 36% of them.)
function pressingNearest(seen, range = AIM.range) {
  let best = null;
  for (let i = 0; i < seen.length; i++) {
    const e = seen[i];
    if (pressing(e, range) && (!best || e.dist < best.dist)) best = e;
  }
  return best;
}

// What track reads of each candidate, a frame: { c, dist, off }, in order
// nearest the nose first. Its records and its list are kept from call to
// call and written over (track runs every frame, over sixty candidates in a
// big fight, and making them fresh was 25 KB a frame); nothing it hands back
// holds one.
const seenList = [];
const seenPool = [];
const aim = [0, 0, 0];
function look(s, candidates, lock, range = AIM.range) {
  nose(s, aim);
  const far = range * 1.3;
  const sought = lock?.manual ? lock.id : undefined; // (one picked by hand is looked for however far it's gone)
  let n = 0;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const p = c.at;
    const dx = X(p) - s.x;
    const dy = Y(p) - s.y;
    const dz = Z(p) - s.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > far && c.id !== sought) continue;
    // (bearing's sums, in its order, so the angle is the same to the last bit)
    const off = dist < 1e-6 ? 0 : Math.acos(clamp(aim[0] * (dx / dist) + aim[1] * (dy / dist) + aim[2] * (dz / dist), -1, 1));
    let e = seenPool[n];
    if (!e) e = seenPool[n] = { c: null, dist: 0, off: 0 };
    e.c = c;
    e.dist = dist;
    e.off = off;
    // in order as it goes (an insertion sort, stable as the sort it stands
    // for: Array's sort copies the list to sort it, and the order barely
    // moves from one frame to the next)
    let j = n++;
    while (j > 0 && seenList[j - 1].off > off) {
      seenList[j] = seenList[j - 1];
      j--;
    }
    seenList[j] = e;
  }
  seenList.length = n;
  for (let i = n; i < seenPool.length; i++) seenPool[i].c = null; // (no candidate kept alive by a record not in use)
  return seenList;
}

// The one after you nearest the ship, wherever it is (behind too), never a friend or a neutral: what a hold of the
// target key picks (lane 2, slice 4); null with nothing after you
export function onYou(s, candidates) {
  let best = null;
  let near = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!(c.threat > 0) || sideOf(c) !== 'foe') continue;
    const d = Math.hypot(X(c.at) - s.x, Y(c.at) - s.y, Z(c.at) - s.z);
    if (d < near) {
      near = d;
      best = c;
    }
  }
  return best;
}

// the angle a candidate's half-length fills at its distance (radians; nought with no size)
const apparent = (e) => (e.c.size > 0 && e.dist > 1e-6 ? Math.atan2(e.c.size / 2, e.dist) : 0);
const held = (e, hold = AIM.hold, range = AIM.range) => e.off < hold && e.dist <= range * 1.3;

function find(seen, id) {
  for (let i = 0; i < seen.length; i++) if (seen[i].c.id === id) return seen[i];
  return null;
}

// the best to pick up inside `cone`: nearest the nose, nearer counting
// for a little and one coming at you for more
function pick(seen, cone, not = null, range = AIM.range, baseCone = AIM.cone) {
  let best = null;
  let score = Infinity;
  for (let i = 0; i < seen.length; i++) {
    const e = seen[i];
    if (e === not || e.off > cone || e.dist > range) continue;
    const side = sideOf(e.c);
    if (side === 'friend') continue;
    // (how far off the nose its edge is, not its middle: a near ship filling the sight beats a dot beside it, §3.1)
    const k = Math.max(0, e.off - apparent(e)) / baseCone + 0.35 * (e.dist / range) - AIM.threat * clamp(e.c.threat || 0, 0, 1) + (side === 'neutral' ? AIM.neutral : 0);
    if (k < score) {
      score = k;
      best = e;
    }
  }
  return best;
}

// the lock held on with `out` seconds of grace used: the same lock back when
// nothing about it has changed (so a steady lock makes nothing a frame), or
// a new one
function keep(lock, out) {
  if (out === lock.out && lock.wide === undefined && (lock.manual ? lock.manual === true : !('manual' in lock))) return lock;
  return lock.manual ? { id: lock.id, out, manual: true } : { id: lock.id, out };
}

// Where a bolt fired now from `from` at `speed` meets a target at `at`
// moving at `vel`: { x, y, z, t } (t: seconds till it gets there), or null
// when it never would (the target's too fast, or the maths has no answer).
export function intercept(from, speed, at, vel) {
  const dx = X(at) - X(from);
  const dy = Y(at) - Y(from);
  const dz = Z(at) - Z(from);
  const vx = X(vel);
  const vy = Y(vel);
  const vz = Z(vel);
  // |d + v t| = speed t
  const a = vx * vx + vy * vy + vz * vz - speed * speed;
  const b = 2 * (dx * vx + dy * vy + dz * vz);
  const c = dx * dx + dy * dy + dz * dz;
  let t;
  if (Math.abs(a) < 1e-6) {
    if (Math.abs(b) < 1e-9) return null;
    t = -c / b;
  } else {
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const r = Math.sqrt(disc);
    const t1 = (-b - r) / (2 * a);
    const t2 = (-b + r) / (2 * a);
    t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
  }
  if (!(t > 0) || !Number.isFinite(t)) return null;
  return { x: X(at) + vx * t, y: Y(at) + vy * t, z: Z(at) + vz * t, t };
}

// The same for a target that is turning (the design's §3.4): `acc` is how its velocity is changing ({ x, y, z } a
// second, the sight's own reading of it). A fighter in a turn keeps its speed and swings its way round, so the part
// of `acc` across its way is a turn at |acc⊥| / |vel| radians a second, and where it will be is a point on that
// circle (turnAhead), not on the straight line; a parabola would do for a fifth of a turn and is a ship's length out
// by a radian, which a fighter turns in under half a second. The time of flight is taken again from each answer,
// `rounds` times. With no `acc`, or none to speak of, it is intercept's answer to the last bit.
export function solve(from, speed, at, vel, acc = null, rounds = 3) {
  const first = intercept(from, speed, at, vel);
  if (!first || !acc) return first;
  const vx = X(vel);
  const vy = Y(vel);
  const vz = Z(vel);
  const v2 = vx * vx + vy * vy + vz * vz;
  if (v2 < 1e-9) return first;
  // (the part of acc across the way it is going: the turn; the part along it, a change of speed, is left out)
  const along = (X(acc) * vx + Y(acc) * vy + Z(acc) * vz) / v2;
  const px = X(acc) - vx * along;
  const py = Y(acc) - vy * along;
  const pz = Z(acc) - vz * along;
  const p2 = px * px + py * py + pz * pz;
  if (p2 < 1e-9) return first;
  const v = Math.sqrt(v2);
  const p = Math.sqrt(p2);
  const w = p / v; // radians a second
  const out = { x: first.x, y: first.y, z: first.z, t: first.t };
  for (let i = 0; i < rounds; i++) {
    turnAhead(out, at, vx, vy, vz, px / p, py / p, pz / p, v, w, out.t);
    const dx = out.x - X(from);
    const dy = out.y - Y(from);
    const dz = out.z - Z(from);
    out.t = Math.sqrt(dx * dx + dy * dy + dz * dz) / speed;
  }
  if (!(out.t > 0) || !Number.isFinite(out.t)) return first;
  return turnAhead(out, at, vx, vy, vz, px / p, py / p, pz / p, v, w, out.t);
}
// where a ship at `at` going (vx, vy, vz) at speed `v`, turning toward the unit (nx, ny, nz) at `w` radians a
// second, is `t` on: round its circle of radius v / w (into `out`'s x, y, z)
function turnAhead(out, at, vx, vy, vz, nx, ny, nz, v, w, t) {
  const a = w * t;
  const s = Math.sin(a) / w; // (along its way now)
  const c = ((1 - Math.cos(a)) * v) / w; // (toward the middle of the turn)
  out.x = X(at) + vx * s + nx * c;
  out.y = Y(at) + vy * s + ny * c;
  out.z = Z(at) + vz * s + nz * c;
  return out;
}

// Where a target at `at` going `vel`, its way changing by `acc` across it (a turn), is `t` seconds on, round the
// circle that turn makes (into `out`'s x, y, z); with no turn to speak of, straight on. What solve leads by, and
// what the sight holds its own reading of the turn against.
export function aheadOnTurn(at, vel, acc, t, out = { x: 0, y: 0, z: 0 }) {
  const vx = X(vel);
  const vy = Y(vel);
  const vz = Z(vel);
  const v2 = vx * vx + vy * vy + vz * vz;
  if (acc && v2 > 1e-9) {
    const along = (X(acc) * vx + Y(acc) * vy + Z(acc) * vz) / v2;
    const px = X(acc) - vx * along;
    const py = Y(acc) - vy * along;
    const pz = Z(acc) - vz * along;
    const p2 = px * px + py * py + pz * pz;
    if (p2 > 1e-9) {
      const v = Math.sqrt(v2);
      const p = Math.sqrt(p2);
      return turnAhead(out, at, vx, vy, vz, px / p, py / p, pz / p, v, p / v, t);
    }
  }
  out.x = X(at) + vx * t;
  out.y = Y(at) + vy * t;
  out.z = Z(at) + vz * t;
  return out;
}

// How good a lead is, 0 to 1: `miss` is how far out the sight's own reading of the target's way has lately been
// over a shot's flight (map units: sight.js says where the target will be and then looks), `size` the target's
// length. 1 while the miss is nothing, 0 once it is half the ship's length and the bolt's own forgiveness, which is
// a shot that would have gone by.
export function leadQuality(miss, size) {
  return miss > 0 ? clamp(1 - miss / ((size > 0 ? size : 0) / 2 + 0.12), 0, 1) : 1;
}

// How much of the bend onto `want` (the way to the lead point) a shot along
// `dir` gets: 1 inside AIM.assist, 0 past AIM.assistEdge, fading between;
// the cones a little taller than they are wide (AIM.vertical), and both
// scaled by `strength` (the visitor's setting: 0 is no help at all). `cone`,
// one of ASSIST_BY's, in place of AIM's own.
export function assistAmount(dir, want, strength = 1, cone = null) {
  if (!(strength > 0)) return 0;
  const a = aimAngles(dir);
  const b = aimAngles(want);
  const yaw = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * Math.cos((a.pitch + b.pitch) / 2);
  const dp = (b.pitch - a.pitch) / AIM.vertical;
  const off = Math.sqrt(yaw * yaw + dp * dp);
  const full = (cone ? cone.assist : AIM.assist) * strength;
  const edge = (cone ? cone.edge : AIM.assistEdge) * strength;
  if (off <= full) return 1;
  if (off >= edge) return 0;
  const u = 1 - (off - full) / (edge - full);
  return u * u * (3 - 2 * u); // C¹ smoothstep gimbal falloff
}

// How much of the stick's own turn and climb is left with a shot along `dir` this far off `want` (the way to the
// lead): FRICTION.least on it, 1 from FRICTION.reach times the cone's edge out, eased between (smoothstep), and
// scaled by `strength`. The angle is measured as assistAmount measures it.
export function aimFriction(dir, want, cone = null, strength = 1) {
  const edge = (cone ? cone.edge : AIM.assistEdge) * FRICTION.reach;
  if (!(strength > 0) || !(edge > 0)) return 1;
  const a = aimAngles(dir);
  const b = aimAngles(want);
  const yaw = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * Math.cos((a.pitch + b.pitch) / 2);
  const dp = (b.pitch - a.pitch) / AIM.vertical;
  const off = Math.sqrt(yaw * yaw + dp * dp);
  if (off >= edge) return 1;
  let k = 1 - off / edge;
  k = k * k * (3 - 2 * k);
  k *= Math.min(1, strength);
  return 1 - (1 - FRICTION.least) * k;
}

// A shot's direction, helped onto `want` that much.
export function assist(dir, want, strength = 1, cone = null) {
  const k = assistAmount(dir, want, strength, cone);
  if (k >= 1) return [...want];
  if (k <= 0) return [...dir];
  return unit([dir[0] + (want[0] - dir[0]) * k, dir[1] + (want[1] - dir[1]) * k, dir[2] + (want[2] - dir[2]) * k]);
}

// The nudge the stick gets toward a lock's lead point (`lead`: { x, y, z }
// or [x, y, z]), in the ship's own frame: { turn, climb }, each −1…1 (turn
// right and climb positive), at most AIM.trackMax of full stick, growing
// with the angle off (AIM.trackGain) and fading to nothing at AIM.trackCone;
// `strength` is the visitor's setting (0: none). `stick` is what the pilot
// is asking for already ({ turn, climb }): on an axis where they push the
// other way, the nudge lets go. With `gate` (a pad's, touch's: ASSIST_BY),
// it amplifies the pilot's own hand and never aims for one: on an axis the
// stick isn't already pushing toward the lead it gives nothing, and it
// grows with the push up to AIM.gateFull of full stick.
export function trackNudge(s, lead, strength = 1, stick = null, gate = false) {
  const none = { turn: 0, climb: 0 };
  if (!(strength > 0) || !lead || gate === 'mouse') return none;
  const d = dirTo(s, lead);
  const q = fromAngles(s.heading || 0, s.pitch || 0, s.bank || 0);
  const [x, y, z] = rotate(conj(q), d); // in the ship's frame: nose −z, up +y, right +x
  const off = Math.acos(clamp(-z, -1, 1));
  if (off >= AIM.trackCone || off < 1e-9) return none;
  const edge = 1 - clamp((off - AIM.trackCone * 0.6) / (AIM.trackCone * 0.4), 0, 1);
  const k = AIM.trackMax * strength * edge;
  const yaw = Math.atan2(x, -z);
  const pitch = Math.asin(clamp(y, -1, 1));
  let turn = clamp(yaw * AIM.trackGain, -1, 1) * k;
  let climb = clamp(pitch * AIM.trackGain, -1, 1) * k;
  if (stick) {
    // (any push the other way and it lets go on that axis: a nudge that
    // outweighed a light push would turn the ship against the pilot's hand)
    const against = (n, v) => (n * (v || 0) < 0 && Math.abs(v) > AIM.trackDead ? 0 : n);
    turn = against(turn, stick.turn);
    climb = against(climb, stick.climb);
  }
  if (gate) {
    // C¹-smooth bounded pull for pad/touch: zero value and zero slope across trackDead and gateFull.
    const cap = AIM.gatedMax * Math.min(1.6, strength);
    const toward = (n, v) => {
      const p = v || 0;
      if (!(n * p > 0)) return 0;
      const u = clamp((Math.abs(p) - AIM.trackDead) / Math.max(1e-6, AIM.gateFull - AIM.trackDead), 0, 1);
      const s = u * u * (3 - 2 * u);
      return Math.sign(n) * Math.min(Math.abs(n), cap) * s;
    };
    turn = toward(turn, stick?.turn);
    climb = toward(climb, stick?.climb);
  }
  if (Math.abs(turn) < 1e-12) turn = 0;
  if (Math.abs(climb) < 1e-12) climb = 0;
  return { turn, climb };
}

// a direction as the ship's own angles: the heading that points along it
// and the pitch up it (for turning a bolt to face the way it flies)
export function aimAngles(dir) {
  const d = unit(dir);
  return { heading: Math.atan2(-d[0], -d[2]), pitch: Math.asin(clamp(d[1], -1, 1)) };
}

// Whether a bolt going from `b0` to `b1` this frame touched a target going
// from `t0` to `t1` (within `r` of its middle), both moving at once: how far
// through the frame they met (0 to 1), or null. (Tested against where the
// target is only at the end of the frame, a quick one crossing the bolt's
// path is missed.)
// (now lib/combat/contact.js's sweptSpheres)
export { sweptSpheres as sweptHit } from '../contact';

// Where a marker for something off the screen goes: on the edge of the open
// part of the canvas (`rect`: { x, y, w, h }), `pad` px in, on the line from
// its middle out toward the thing's projected point (`p`: { x, y } in px and
// z, its depth in front; one behind the camera projects through the middle,
// so the way to it is turned round), and the angle the arrow turns to point
// that way (radians, 0 is right, growing clockwise as CSS does).
// (This and onScreen take the point, not its numbers: the HUD's writer calls
// them each frame, and a number handed to a call the engine hasn't inlined is
// made into an object of its own.)
export function edgeOf(p, rect, pad = 28, out = { x: 0, y: 0, angle: 0 }) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const hw = Math.max(1, rect.w / 2 - pad);
  const hh = Math.max(1, rect.h / 2 - pad);
  const way = p.z > 0 ? 1 : -1;
  const dx = (p.x - cx) * way;
  const dy = (p.y - cy) * way;
  const l = Math.sqrt(dx * dx + dy * dy);
  if (l < 1e-6) {
    out.x = cx;
    out.y = cy - hh;
    out.angle = -Math.PI / 2;
    return out;
  }
  const ux = dx / l;
  const uy = dy / l;
  const k = Math.min(hw / Math.max(1e-6, Math.abs(ux)), hh / Math.max(1e-6, Math.abs(uy)));
  out.x = cx + ux * k;
  out.y = cy + uy * k;
  out.angle = Math.atan2(uy, ux);
  return out;
}

// is a projected point (`p`: { x, y } in screen px, z its depth in front of
// the camera) where a bracket can sit: in front, and inside the open area
// with a margin
export function onScreen(p, rect, margin = 24) {
  return p.z > 0.3 && p.x >= rect.x + margin && p.x <= rect.x + rect.w - margin && p.y >= rect.y + margin && p.y <= rect.y + rect.h - margin;
}

// Capital subsystem target priority: live dome/shield → turret/battery → engine → hangar → bridge/reactor → other.
function subtargetRank(part) {
  const k = String(part.kind ?? part.role ?? part.type ?? part.group ?? part.id ?? '').toLowerCase();
  if (/dome|shield/.test(k)) return 0;
  if (/turret|battery|gun|cannon/.test(k)) return 1;
  if (/engine|thruster|drive/.test(k)) return 2;
  if (/hangar|bay/.test(k)) return 3;
  if (/bridge|reactor|core|command/.test(k)) return 4;
  return 5;
}

const isLivePart = (part) => Boolean(part && part.id !== undefined && part.id !== null && !part.dead && !part.destroyed && part.alive !== false && (part.hp === undefined || part.hp > 0));

// Cycle through live capital ship subsystems in priority order (`dir = 1` forward, `-1` backward).
// Returns the chosen subsystem's `id`, or `null` when no live subsystems remain.
export function cycleSubtarget(parts, currentId, dir = 1) {
  if (!Array.isArray(parts) || !parts.length) return null;
  const live = parts
    .map((part, index) => ({ part, index, rank: subtargetRank(part) }))
    .filter((entry) => isLivePart(entry.part))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
  if (!live.length) return null;
  const step = dir < 0 ? -1 : 1;
  const idx = live.findIndex((entry) => entry.part.id === currentId);
  if (idx < 0) return (step < 0 ? live[live.length - 1] : live[0]).part.id;
  return live[(idx + step + live.length) % live.length].part.id;
}
