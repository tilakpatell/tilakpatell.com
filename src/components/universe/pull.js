// The two great portals' pulls: the Maelstrom's tractor beam at the Star
// Wars gate, and the Curve Rift's grab at the portal into the Curve. Pure
// numbers, tested in Node; pullScene.js draws them and moves the ship.
//
// The Maelstrom's beam: closing in on the gate within BEAM.reach, the beam
// catches the ship (an alarm, a blue cone from the gate) and hauls it in,
// harder the nearer. Holding the boost for BEAM.breakFree seconds while it
// only has you breaks free (the beam rests BEAM.rest seconds before it will
// catch again); inside BEAM.lock it's locked: no breaking free, the nose
// come round onto the gate (BEAM.turn a second at most, so it goes into the
// mouth nose first however it was caught), the haul slowed to a glide while the camera stands
// back to take in the whole gate (portalShot.js), then quicker and quicker
// into the eye, and through at its middle (the gate's own way through to
// /galaxy: the scene's 'portal').
//
// The Rift's grab: closing in on the portal within RIFT.reach, it takes the
// ship: carried round it on a tightening spiral, round faster the nearer (goo
// down a plughole), squashed and stretched as it goes, and through at its
// middle (the scene's portalThrough).
//
// Both hauls keep a speed, `st.v`, come round toward the one they want
// (portalShot.js's haulTarget and toward), so the ship never lurches: a
// glide out past the pull's `park` (about where the shot's camera stops),
// then a dip and a dive into the middle.
//
// Neither catches a ship that isn't closing in (one parked beside, or come
// out of the far end and going on away): only one whose way is on toward it.
// Nor one that didn't fly into its reach: a ship that comes to be inside it
// some other way (out of the portal home, out of a jump, a respawn, a
// take-off, back from a pause) is spared until it has been out of it once;
// coming home through the Rift put you 82 units off it, and turning to look
// round had it take you straight back in (2026-12-06). Nor one on a trip
// somewhere else (`trip`: the autopilot's), going past it.
//
// SPIRALS: [{ id, at, r, colors, seed, form }]: the nebula renderer's own (nebula/); `at` is its portal's place, live
// PULLS: [{ id, kind: 'beam' | 'rift', at, reach, gate, lane, frame, park }]
//   frame: the radius the shot keeps in view; park: where the haul's dive begins
// freshPull() → the state: { phase: 'free', id: null, held: 0, restUntil: 0, k: 0, t: 0, v: 0, spared: [], seen: null }
//   (spared: the pulls the ship came to be inside without flying in; seen: where and when it was last stepped)
// pullStep(st, ship, { boost, dt, now, trip }) → { st, ship, events: [{ type: 'caught' | 'locked' | 'broke' | 'through', id }] }
//   trip: where the autopilot's taking it (a place id), or null: a pull catches it only on a trip to that pull
//   st.k, 0 … 1: how hard it has you (the beam's cone, the alarm, the squash)
// squashOf(st) → [across, along]: the ship's scale in the Rift's grab (1, 1 outside it)

import { FOV } from './flight';
import { POSITIONS, REACH } from './layout';
import { SHOT, fitDistance, haulTarget, toward, turnToward } from './portalShot';
import { portalById } from './portals';

export const BEAM = Object.freeze({
  reach: 4500, // where it catches you
  lock: 1400, // and where there's no getting away
  least: 150, // how fast it hauls at its reach (a second)
  most: 900, // and at the lock
  glide: 220, // locked, how fast it hauls you while the whole gate's in view
  dip: 220, // where the dive begins (its park)
  dive: 1400, // and at the gate's middle
  settle: 0.4, // seconds the haul's speed takes to come most of the way round to the one it wants
  breakFree: 1.6, // seconds of boost to break free
  rest: 20, // seconds after that before it'll catch again
  closing: 0.5, // the least the ship's way must be onto it (a cosine), moving, to be caught
  turn: 2.4, // locked, radians a second at most the nose comes round onto the gate (a half turn in 1.3 s, well inside the glide)
});

export const RIFT = Object.freeze({
  reach: 1600,
  through: 0.3, // the portal's radii from its middle where you're through
  swirl: 260, // how fast it carries you round it (units a second, across): round faster the nearer
  turnIn: 6, // and at most, radians a second
  level: 2.5, // how quickly it brings you level with it (a second)
  glide: 420, // how fast it draws you in (units a second), the camera riding along
  dip: 80, // where the dive begins (its park): slow, round the portal's face
  dive: 460, // and at its middle
  settle: 0.4,
  closing: 0.5,
});

// The two great spirals round the portals (nebula/'s vortex form, turning;
// deepspace.js adds them), each its eye clear round its portal: the
// Maelstrom a galaxy far, far away seen face on round the Star Wars gate,
// blue arms about a warm core; the Curve Rift the Central Finite Curve's
// green whorl round the portal into the Curve. Both portals go round a sun
// (systems.js, worldsNow.js), so each spiral's `at` is its portal's own
// array, moved in place, and deepspace.js moves the spiral with it (the
// nebula renderer keeps a copy).
export const SPIRALS = Object.freeze([
  Object.freeze({ id: 'maelstrom', at: POSITIONS.starwars, r: 9000, colors: ['#1d3fae', '#7fa8ff', '#ffd9a8'], seed: 'maelstrom', form: 'vortex' }),
  Object.freeze({ id: 'curve-rift', at: portalById('rmportal').at, r: 7000, colors: ['#0f6b3a', '#5dff8f', '#e9ffc2'], seed: 'curve-rift', form: 'rift' }),
]);

const rift = portalById('rmportal');
// (the Rift's goo is drawn past its lip, sectorPortals.js: its splashes reach about 1.3 of its drawn radius)
const pull = (o) => Object.freeze({ ...o, park: fitDistance(o.frame, FOV, 1) - SHOT.back }); // (a landscape view's)
export const PULLS = Object.freeze([
  pull({ id: 'starwars', kind: 'beam', at: POSITIONS.starwars, gate: REACH.starwars, reach: BEAM.reach, lane: REACH.starwars * 2, frame: REACH.starwars }),
  pull({ id: 'rmportal', kind: 'rift', at: rift.at, gate: rift.r, reach: RIFT.reach, lane: (rift.show ?? rift.r) * 2, frame: (rift.show ?? rift.r) * 1.3 }),
]);

export const freshPull = () => ({ phase: 'free', id: null, held: 0, restUntil: 0, k: 0, t: 0, v: 0, spared: [], seen: null });

// How a ship that didn't fly where it is is told: a step longer than its
// speed could take it (out of a portal, a jump, a respawn), or the first in
// more than GAP seconds (on foot, a take-off, a pause), or the first at all
const LEAP = 60;
const GAP = 0.5;
const NONE = Object.freeze([]);
function watch(st, s, dt, now) {
  const at = [s.x, s.y, s.z];
  const was = st.seen;
  const put = !was || now - was.now > GAP || now < was.now || len(sub(at, was.at)) > Math.max(LEAP, Math.abs(s.speed ?? 0) * Math.max(dt, 1 / 20) * 3);
  const inside = (p) => len(sub(at, p.at)) < p.reach;
  const spared = put ? PULLS.filter(inside).map((p) => p.id) : (st.spared ?? NONE).filter((id) => inside(PULLS.find((p) => p.id === id)));
  return { ...st, spared: spared.length ? spared : NONE, seen: { at, now } };
}
// free again, still knowing where the ship's been
const loose = (st, more = {}) => ({ ...freshPull(), spared: st.spared, seen: st.seen, ...more });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// the ship's way (where its nose goes, ship.js's heading and pitch), as a unit vector
function wayOf(s) {
  const cp = Math.cos(s.pitch ?? 0);
  return [-Math.sin(s.heading) * cp, Math.sin(s.pitch ?? 0), -Math.cos(s.heading) * cp];
}
// the heading and pitch that put the nose along d
const aim = (d) => {
  const l = len(d) || 1;
  return { heading: Math.atan2(-d[0], -d[2]), pitch: Math.asin(Math.max(-1, Math.min(1, d[1] / l))) };
};

// is it coming on toward p, moving?
function closing(s, p, least) {
  if (!(Math.abs(s.speed ?? 0) > 1)) return false;
  const to = sub(p.at, [s.x, s.y, s.z]);
  const l = len(to) || 1;
  const w = wayOf(s);
  const along = (w[0] * to[0] + w[1] * to[1] + w[2] * to[2]) * Math.sign(s.speed);
  // The squared miss distance keeps a flight past the gate outside its pull.
  return along >= l * least && l * l - along * along <= p.lane * p.lane;
}

function catchable(st, s, now, trip) {
  if (now < st.restUntil) return null;
  for (const p of PULLS) {
    if (st.spared.includes(p.id) || (trip != null && trip !== p.id)) continue;
    const d = len(sub([s.x, s.y, s.z], p.at));
    if (d < p.reach && d > p.gate && closing(s, p, p.kind === 'beam' ? BEAM.closing : RIFT.closing)) return p;
  }
  return null;
}

export function pullStep(st, ship, { boost = false, dt = 1 / 60, now = 0, trip = null } = {}) {
  const events = [];
  if (!ship) return { st, ship, events };
  st = watch(st, ship, dt, now);
  if (st.phase === 'free' || st.phase === 'through') {
    const p = st.phase === 'free' ? catchable(st, ship, now, trip) : null;
    if (!p) return { st: st.phase === 'through' ? st : { ...st, k: 0 }, ship, events };
    st = { ...st, phase: p.kind === 'beam' ? 'caught' : 'grabbed', id: p.id, held: 0, t: 0, v: p.kind === 'beam' ? 0 : Math.min(Math.abs(ship.speed ?? 0), RIFT.glide) };
    events.push({ type: 'caught', id: p.id });
  }
  const p = PULLS.find((q) => q.id === st.id);
  const at = [ship.x, ship.y, ship.z];
  const to = sub(p.at, at);
  const d = len(to) || 1e-6;
  if (d > p.reach) return { st: loose(st), ship, events };
  const u = [to[0] / d, to[1] / d, to[2] / d];
  const t = st.t + dt;

  if (p.kind === 'beam') {
    let { phase, held } = st;
    if (phase === 'caught') {
      held = boost ? held + dt : Math.max(0, held - dt * 0.5);
      if (held >= BEAM.breakFree) {
        events.push({ type: 'broke', id: p.id });
        return { st: loose(st, { restUntil: now + BEAM.rest }), ship, events };
      }
      if (d < BEAM.lock) {
        phase = 'locked';
        events.push({ type: 'locked', id: p.id });
      }
    }
    // how hard: by how far in it's hauled you (and wound up over the first second, so it takes hold)
    const near = clamp01((BEAM.reach - d) / (BEAM.reach - p.gate));
    const k = phase === 'locked' ? 1 : Math.min(1, t) * (0.35 + 0.65 * ease(near));
    // caught, harder the nearer the lock; locked, the glide and the dive, come round to from what it had
    // (the step it locks, the caught haul's speed there)
    const hauled = BEAM.least + (BEAM.most - BEAM.least) * ease(clamp01((BEAM.reach - d) / (BEAM.reach - BEAM.lock)));
    const v = phase === 'locked' ? toward(st.phase === 'locked' ? st.v : hauled, haulTarget(d, { park: p.park, glide: BEAM.glide, dip: BEAM.dip, dive: BEAM.dive }), dt, BEAM.settle) : hauled;
    const there = phase === 'locked' && v * dt >= d;
    const step = there || phase === 'locked' ? Math.min(v * dt, d) : Math.min(v * dt, Math.max(0, d - p.gate * 0.5));
    let moved = there ? { ...ship, x: p.at[0], y: p.at[1], z: p.at[2] } : { ...ship, x: ship.x + u[0] * step, y: ship.y + u[1] * step, z: ship.z + u[2] * step };
    if (phase === 'locked') {
      // the nose come round onto the gate, its own drive cut: turned, not
      // snapped, for a ship caught fighting the beam may be side on to it or
      // tail first, and it goes into the mouth nose first
      const n = aim(to);
      moved = { ...moved, heading: turnToward(ship.heading ?? 0, n.heading, dt, BEAM.turn), pitch: turnToward(ship.pitch ?? 0, n.pitch, dt, BEAM.turn), speed: Math.min(Math.abs(moved.speed ?? 0), 5), bank: (moved.bank ?? 0) * 0.9 };
    }
    if (there) {
      events.push({ type: 'through', id: p.id });
      return { st: { ...st, phase: 'through', k: 1, t, held, v }, ship: moved, events };
    }
    return { st: { ...st, phase, held, k, t, v }, ship: moved, events };
  }

  // the Rift: round and in on a tightening spiral, brought level with it,
  // nose along the way. Where the ship is: `d` out from the middle, at a
  // bearing round it and an angle above its level; each step the bearing
  // turns, the angle above eases down and `d` closes at the haul's speed
  const near = clamp01((RIFT.reach - d) / (RIFT.reach - p.gate));
  const w = Math.min(RIFT.turnIn, RIFT.swirl / Math.max(d, 1));
  const v = toward(st.v, haulTarget(d, { park: p.park, glide: RIFT.glide, dip: RIFT.dip, dive: RIFT.dive }), dt, RIFT.settle);
  const d2 = Math.max(0, d - v * dt);
  const r = Math.hypot(to[0], to[2]);
  const a = Math.atan2(-to[2], -to[0]) + w * dt;
  const above = Math.atan2(-to[1], r) * Math.exp(-RIFT.level * dt);
  const r2 = d2 * Math.cos(above);
  const nx = p.at[0] + Math.cos(a) * r2;
  const ny = p.at[1] + d2 * Math.sin(above);
  const nz = p.at[2] + Math.sin(a) * r2;
  // (the nose part along the way round, part onto the portal, so it's in view the whole way in)
  const n = aim([nx - ship.x + (p.at[0] - nx) * 0.04 * dt * 60, 0, nz - ship.z + (p.at[2] - nz) * 0.04 * dt * 60]);
  const moved = { ...ship, x: nx, y: ny, z: nz, heading: n.heading, pitch: 0, speed: Math.min(Math.abs(ship.speed ?? 0), 5), bank: -0.6 * near };
  const k = Math.min(1, t * 1.5) * (0.4 + 0.6 * near);
  if (d2 <= p.gate * RIFT.through) {
    events.push({ type: 'through', id: p.id });
    return { st: { ...st, phase: 'through', k: 1, t, v }, ship: moved, events };
  }
  return { st: { ...st, k, t, v }, ship: moved, events };
}

// the ship's scale in the Rift's grab: stretched along its way and thinned
// across, wobbling (the show's portal: squash and stretch), back to 1, 1 in the beam and free
export function squashOf(st) {
  if (st.id !== 'rmportal' || st.phase === 'free') return [1, 1];
  const along = 1 + 0.9 * st.k + 0.12 * Math.sin(st.t * 17) * st.k;
  return [1 / Math.sqrt(along), along];
}

// a word for the HUD's note when it happens
export const PULL_WORDS = Object.freeze({
  starwars: { caught: 'Tractor beam! Hold boost to break free', locked: 'Locked on: it’s taking you in', broke: 'Broke free of the beam' },
  rmportal: { caught: 'The portal’s got you!' },
});
