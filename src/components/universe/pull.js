// The two great portals' pulls: the Maelstrom's at the Star Wars gate, and
// the Curve Rift's grab at the portal into the Curve. Pure numbers, tested
// in Node; pullScene.js draws them and moves the ship.
//
// The Maelstrom's pull: closing in on the gate within BEAM.reach, it takes
// the ship unseen (the owner, 2026-12-10, of the tractor beam that drew it:
// “Get rid of the beam I don't like it”, “Make it suck you in invisible or
// something if you get too close”) and hauls it in, harder the nearer:
// felt in a faint shake and the ship turning for the gate under your hands,
// said by the HUD. (Its names, BEAM and the kind 'beam', are the beam's
// that drew it once.) Holding the boost for BEAM.breakFree seconds while it
// only has you breaks free (it rests BEAM.rest seconds before it will catch
// again). Inside BEAM.lock the gate's gravity has it (the owner's pick,
// 2026-12-10: “Beam, then gravity”): no breaking free, the ship swirled
// round the eye on a tightening spiral and down into it, the haul slowed to
// a glide while the camera stands back to take in the whole gate and the
// swirl (portalShot.js, portalShotScene.js), then quicker and quicker into
// the eye, and through at its middle (the gate's own way through to
// /galaxy: the scene's 'portal').
//
// The well: the line out from the gate's middle through the ship as gravity
// takes it, `o`, is its axis. The ship's distance along it, `a`, closes at
// the haul's speed as the pull's locked haul did; its distance off it is
// WELL.wide gate radii times `bump` of how far in it is (16x²(1 − x)²:
// nothing as gravity takes it and at the eye, and flat at both, so its way
// has no kink at either; all of it half way); and it goes round it, the
// turn eased in over WELL.ease seconds, swirl / its distance off a second,
// no more than WELL.turnIn (proofs/Proofs/Well.lean). Its nose follows its
// way, coming onto the eye as it nears (no faster than BEAM.turn), banked
// into the swirl.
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
// The draw: a ship come to a great portal (a trip's end there, `came`:
// the jump parks it GATE_OUT of its pull's reach, facing the whole of it,
// nav.js) is drawn in as it goes forward toward it (the owner, 2026-12-09:
// “make it seamless with the jump and when we go forward and the portal is
// pulling you in”): slow at first, taking hold over DRAW.wind seconds, then
// quicker the nearer, coming to its pull's own speed at its reach, where
// the pull has it, so the ship's way in never lurches. A trip on through it
// (`onward`), or a deliberate arrival facing the Rift, needs no push.
// Turned away from it, backing off
// or on a trip somewhere else, it lets go, and doesn't draw it again till it
// is come to again; a ship that flies there, or comes there any other way,
// is left to the pulls' own rules.
//
// Neither catches a ship that isn't closing in (one parked beside, or come
// out of the far end and going on away): only one whose way is on toward it.
// Nor one that didn't fly into its reach: a ship that comes to be inside it
// some other way (out of the portal home, out of a jump, a respawn, a
// take-off, back from a pause) is spared until it has been out of it once;
// coming home through the Rift put you 82 units off it, and turning to look
// round had it take you straight back in (2026-12-06). Throttling forward on
// a course into the Rift's mouth opts back in from inside its reach. Nor one on a trip
// somewhere else (`trip`: the autopilot's), going past it.
//
// SPIRALS: [{ id, at, r, colors, seed, form }]: the nebula renderer's own (nebula/); `at` is its portal's place, live
// PULLS: [{ id, kind: 'beam' | 'rift', at, reach, gate, lane, frame, park }]
//   frame: the radius the shot keeps in view; park: where the haul's dive begins
// freshPull() → the state: { phase: 'free', id: null, held: 0, restUntil: 0, k: 0, t: 0, v: 0, spared: [], seen: null, came: null, near: null }
//   (spared: the pulls the ship came to be inside without flying in; seen: where and when it was last stepped;
//   came: the trip's end last seen; near: the pull it came to, which may draw it, till it's out of DRAW.out of it)
//   phase: 'free', 'drawn' (the draw), 'caught' or 'locked' (the gate's), 'grabbed' (the Rift's), 'through'
// pullStep(st, ship, { boost, throttle, dt, now, trip, came, onward }) → { st, ship, events: [{ type: 'drawn' | 'caught' | 'locked' | 'broke' | 'through', id }] }
//   trip: where the autopilot's taking it (a place id), or null: a pull catches it only on a trip to that pull
//   came: the trip's end (the scene's state.arrived: { id }, a new object each time), or null
//   onward: a trip goes on through the portal it came to (the scene's state.then): drawn in without a push
// drawTarget(d, pull) → how fast the draw wants to take the ship `d` from the pull's portal (its wind-up aside)
//   st.k, 0 … 1: how hard it has you (the shake, the alarm, the squash)
//   st.well, in the gate's gravity: { o, e1, e2, a0, a, rho, phi, t }, its axis (out toward where the
//   ship was as it took it), two ways square to it, the distance along it at the start and now, the
//   distance off it, the angle round it and the seconds in it
// wellRadius(x, gate) → the ship's distance off the well's axis `x` of the way in (0 at the lock, 1 at the eye)
// wellTurn(rho, t) → how fast it goes round the axis, radians a second, `t` seconds in the well
// squashOf(st) → [across, along]: the ship's scale in the Rift's grab (1, 1 outside it)

import { FOV } from './flight';
import { POSITIONS, REACH } from './layout';
import { SHOT, fitDistance, haulTarget, toward, turnToward } from './portalShot';
import { portalById } from './portals';

export const BEAM = Object.freeze({
  reach: 2400, // where it catches you: close (the owner's “if you get too close”), a thousand short of the lock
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
  turn: 2.4, // in the gate's gravity, radians a second at most the nose turns (a half turn in 1.3 s)
});

// the gate's gravity, inside BEAM.lock
export const WELL = Object.freeze({
  wide: 1.3, // the most the ship is off the axis, half way in, in gate radii (out past the mouth's rim)
  swirl: 900, // how fast it goes round (units a second, across): round faster the nearer the axis
  turnIn: 5.5, // and at most, radians a second
  ease: 0.6, // seconds the turn takes to come in as gravity takes it
  least: 1, // (the distance off the axis below which the turn is held at turnIn)
  bank: 0.6, // radians, banked into the swirl
});

const bump = (x) => (x <= 0 || x >= 1 ? 0 : 16 * x * x * (1 - x) * (1 - x));
export const wellRadius = (x, gate) => WELL.wide * gate * bump(x);
export const wellTurn = (rho, t) => Math.min(WELL.turnIn, WELL.swirl / Math.max(rho, WELL.least)) * Math.min(1, Math.max(0, t) / WELL.ease);

// the draw, a ship come to a great portal: out to `out` of its pull's reach
export const DRAW = Object.freeze({
  out: 1.6, // its edge, in its pull's reaches (the jump parks the ship GATE_OUT, 1.25: nav.js)
  least: 40, // how fast it draws the ship there (units a second), up to its pull's own speed at its reach
  wind: 1.5, // seconds it takes to take hold
  closing: 0.7, // the push that starts it: the ship going forward, its way onto the portal (a cosine) at least this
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

export const freshPull = () => ({ phase: 'free', id: null, held: 0, restUntil: 0, k: 0, t: 0, v: 0, spared: [], seen: null, came: null, near: null });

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
// free again, still knowing where the ship's been (and which trip's end it's had: let go, the draw's done with it)
const loose = (st, more = {}) => ({ ...freshPull(), spared: st.spared, seen: st.seen, came: st.came, ...more });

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
function closing(s, p, least, lane = p.lane) {
  if (!(Math.abs(s.speed ?? 0) > 1)) return false;
  const to = sub(p.at, [s.x, s.y, s.z]);
  const l = len(to) || 1;
  const w = wayOf(s);
  const along = (w[0] * to[0] + w[1] * to[1] + w[2] * to[2]) * Math.sign(s.speed);
  // The squared miss distance keeps a flight past the gate outside its pull.
  return along >= l * least && l * l - along * along <= lane * lane;
}

function catchable(st, s, now, trip, throttle) {
  if (now < st.restUntil) return null;
  for (const p of PULLS) {
    if (trip != null && trip !== p.id) continue;
    const d = len(sub([s.x, s.y, s.z], p.at));
    if (d >= p.reach || d <= p.gate) continue;
    if (st.spared.includes(p.id)) {
      // A pilot placed near C-137 can fly straight back into the visible mouth.
      // Coasting, looking round and flying past it still leave the ship free.
      if (p.kind === 'rift' && throttle > 0 && s.speed > 0 && closing(s, p, DRAW.closing, rift.take ?? rift.r)) return p;
    } else if (closing(s, p, p.kind === 'beam' ? BEAM.closing : RIFT.closing)) return p;
  }
  return null;
}

// the pull's haul `d` from the gate: harder the nearer the lock
const hauledAt = (d) => BEAM.least + (BEAM.most - BEAM.least) * ease(clamp01((BEAM.reach - d) / (BEAM.reach - BEAM.lock)));

// The draw (see DRAW): from DRAW.least at its edge up to the pull's own speed
// at its reach, eased (proofs/Proofs/Draw.lean): the beam's haul there, and the
// Rift's glide out past its park, which its grab goes on from
const drawMost = (p) => (p.kind === 'beam' ? hauledAt(p.reach) : RIFT.glide);
export const drawTarget = (d, p) => DRAW.least + (drawMost(p) - DRAW.least) * ease(clamp01((DRAW.out * p.reach - d) / ((DRAW.out - 1) * p.reach)));

const pullById = (id) => PULLS.find((p) => p.id === id);
const outOfDraw = (s, p) => len(sub([s.x, s.y, s.z], p.at)) > p.reach * DRAW.out;
// a trip's end, seen once: come to a great portal, within its draw, it's the pull that may draw the ship (till it's out of it)
function cameTo(st, s, came) {
  let { near } = st;
  if (came && came !== st.came) {
    const p = pullById(came.id);
    return { ...st, came, near: p && !outOfDraw(s, p) ? p.id : null };
  }
  if (near && outOfDraw(s, pullById(near))) near = null;
  return near === st.near ? st : { ...st, near };
}
// how far the ship's way is onto p (a cosine: its nose's, astern its tail's), moving or not
function onto(s, p) {
  const to = sub(p.at, [s.x, s.y, s.z]);
  const w = wayOf(s);
  return ((w[0] * to[0] + w[1] * to[1] + w[2] * to[2]) / (len(to) || 1)) * ((s.speed ?? 0) < 0 ? -1 : 1);
}
function drawable(st, s, now, trip, onward, throttle) {
  const p = st.near ? pullById(st.near) : null;
  if (!p || now < st.restUntil || (trip != null && trip !== p.id)) return null;
  if (len(sub([s.x, s.y, s.z], p.at)) <= p.reach) return null; // (inside its reach: the pull's own rules)
  if (p.kind === 'rift' && throttle < 0) return null;
  const approaching = p.kind === 'rift' ? (s.speed ?? 0) >= 0 : (s.speed ?? 0) > 1;
  return onward || (approaching && onto(s, p) >= DRAW.closing) ? p : null;
}
// The draw, a step: straight in, at its speed wound up; into the pull's reach, the pull has it, at the speed the draw had
function drawStep(st, ship, p, { dt, trip, throttle, events }) {
  const to = sub(p.at, [ship.x, ship.y, ship.z]);
  const d = len(to) || 1e-6;
  // (turned away, backing off, on a trip somewhere else, or out of it: let go, and done with it)
  if (d > p.reach * DRAW.out || (trip != null && trip !== p.id) || onto(ship, p) <= 0 || (p.kind === 'rift' && throttle < 0)) return { st: loose(st), ship, events };
  const t = st.t + dt;
  const v = drawTarget(d, p) * ease(clamp01(t / DRAW.wind));
  const step = Math.min(v * dt, d);
  const moved = { ...ship, x: ship.x + (to[0] / d) * step, y: ship.y + (to[1] / d) * step, z: ship.z + (to[2] / d) * step };
  if (d - step < p.reach) {
    events.push({ type: 'caught', id: p.id });
    return { st: { ...st, phase: p.kind === 'beam' ? 'caught' : 'grabbed', held: 0, k: 0, t: 0, v, near: null }, ship: moved, events };
  }
  return { st: { ...st, t, v, k: 0 }, ship: moved, events };
}

// a level way square to `o` (any, were `o` straight up or down), and the way square to both
function squareTo(o) {
  const l = Math.hypot(o[2], o[0]);
  const e1 = l > 1e-6 ? [o[2] / l, 0, -o[0] / l] : [1, 0, 0];
  const e2 = [o[1] * e1[2] - o[2] * e1[1], o[2] * e1[0] - o[0] * e1[2], o[0] * e1[1] - o[1] * e1[0]];
  return [e1, e2];
}

// The gate's gravity, a step: in along the well's axis at the haul's speed,
// round it and off it as `bump` has it (see WELL), through at the middle
function wellStep(st, ship, p, d, { dt, t, held, events }) {
  let w = st.phase === 'locked' ? st.well : null;
  if (!w) {
    // (as gravity takes it: its axis the line out from the gate through the ship, which is on it)
    const o = [(ship.x - p.at[0]) / d, (ship.y - p.at[1]) / d, (ship.z - p.at[2]) / d];
    const [e1, e2] = squareTo(o);
    w = { o, e1, e2, a0: d, a: d, rho: 0, phi: 0, t: 0, bank0: ship.bank ?? 0 };
  }
  // the glide and the dive along the axis, come round to from what it had (the step it locks, the pull's speed there)
  const v = toward(st.phase === 'locked' ? st.v : hauledAt(d), haulTarget(w.a, { park: p.park, glide: BEAM.glide, dip: BEAM.dip, dive: BEAM.dive }), dt, BEAM.settle);
  const there = v * dt >= w.a;
  const a = there ? 0 : w.a - v * dt;
  const x = clamp01(1 - a / w.a0);
  const rho = wellRadius(x, p.gate);
  const wt = w.t + dt;
  const phi = w.phi + wellTurn(w.rho, wt) * dt;
  const [c, sn] = [Math.cos(phi), Math.sin(phi)];
  const at = there ? [...p.at] : [0, 1, 2].map((i) => p.at[i] + w.o[i] * a + rho * (c * w.e1[i] + sn * w.e2[i]));
  // the nose: along its way, coming onto the eye as it nears, turned not snapped (a ship caught
  // fighting the pull may be side on to it or tail first; it goes into the mouth nose first), its
  // own drive cut, banked into the swirl
  const way = sub(at, [ship.x, ship.y, ship.z]);
  const wl = len(way);
  const eye = sub(p.at, at);
  const el = len(eye);
  const n = ease(x);
  let dir = [-w.o[0], -w.o[1], -w.o[2]]; // (still, and at the eye: on in)
  if (wl > 1e-9 && el > 1e-9) dir = [0, 1, 2].map((i) => (way[i] / wl) * (1 - n) + (eye[i] / el) * n);
  else if (wl > 1e-9) dir = way;
  const want = aim(dir);
  const bankE = ease(Math.min(1, wt / WELL.ease));
  const moved = {
    ...ship,
    x: at[0],
    y: at[1],
    z: at[2],
    heading: turnToward(ship.heading ?? 0, want.heading, dt, BEAM.turn),
    pitch: turnToward(ship.pitch ?? 0, want.pitch, dt, BEAM.turn),
    speed: Math.min(Math.abs(ship.speed ?? 0), 5),
    bank: (w.bank0 ?? 0) * (1 - bankE) - WELL.bank * bankE,
  };
  const well = { ...w, a, rho, phi, t: wt };
  if (there) {
    events.push({ type: 'through', id: p.id });
    return { st: { ...st, phase: 'through', k: 1, t, held, v, well }, ship: moved, events };
  }
  return { st: { ...st, phase: 'locked', held, k: 1, t, v, well }, ship: moved, events };
}

export function pullStep(st, ship, { boost = false, throttle = 0, dt = 1 / 60, now = 0, trip = null, came = null, onward = false } = {}) {
  const events = [];
  if (!ship) return { st, ship, events };
  st = cameTo(watch(st, ship, dt, now), ship, came);
  if (st.phase === 'free') {
    const q = drawable(st, ship, now, trip, onward, throttle);
    if (q) {
      st = { ...st, phase: 'drawn', id: q.id, t: 0, v: 0 };
      events.push({ type: 'drawn', id: q.id });
    }
  }
  if (st.phase === 'drawn') return drawStep(st, ship, pullById(st.id), { dt, trip, throttle, events });
  if (st.phase === 'free' || st.phase === 'through') {
    const p = st.phase === 'free' ? catchable(st, ship, now, trip, throttle) : null;
    if (!p) return { st: st.phase === 'through' ? st : { ...st, k: 0 }, ship, events };
    st = { ...st, phase: p.kind === 'beam' ? 'caught' : 'grabbed', id: p.id, held: 0, t: 0, v: p.kind === 'beam' ? 0 : Math.min(Math.abs(ship.speed ?? 0), RIFT.glide) };
    events.push({ type: 'caught', id: p.id });
  }
  const p = pullById(st.id);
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
    if (phase === 'locked') return wellStep(st, ship, p, d, { dt, t, held, events });
    // the pull, unseen: straight in, harder the nearer the lock (and wound up over the first second, so it takes hold)
    const near = clamp01((BEAM.reach - d) / (BEAM.reach - p.gate));
    const k = Math.min(1, t) * (0.35 + 0.65 * ease(near));
    const v = hauledAt(d);
    const step = Math.min(v * dt, Math.max(0, d - p.gate * 0.5));
    const moved = { ...ship, x: ship.x + u[0] * step, y: ship.y + u[1] * step, z: ship.z + u[2] * step };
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
  // (the nose part along the way round, part onto the portal, so it’s in view the whole way in)
  const n = aim([nx - ship.x + (p.at[0] - nx) * 0.04 * dt * 60, 0, nz - ship.z + (p.at[2] - nz) * 0.04 * dt * 60]);
  const easeR = dt > 0 ? 1 - Math.exp(-6 * dt) : 0;
  const hK = Math.max(easeR, ease(clamp01(t / 0.3)));
  const h0 = ship.heading ?? 0;
  const dh = Math.atan2(Math.sin(n.heading - h0), Math.cos(n.heading - h0));
  const p0 = ship.pitch ?? 0;
  const b0 = ship.bank ?? 0;
  const moved = {
    ...ship,
    x: nx,
    y: ny,
    z: nz,
    heading: h0 + dh * hK,
    pitch: p0 - p0 * easeR,
    speed: Math.min(Math.abs(ship.speed ?? 0), 5),
    bank: b0 + (-0.6 * near - b0) * easeR,
  };
  const k = Math.min(1, t * 1.5) * (0.4 + 0.6 * near);
  if (d2 <= p.gate * RIFT.through) {
    events.push({ type: 'through', id: p.id });
    return { st: { ...st, phase: 'through', k: 1, t, v }, ship: moved, events };
  }
  return { st: { ...st, k, t, v }, ship: moved, events };
}

// the ship's scale in the Rift's grab: stretched along its way and thinned
// across, wobbling (the show's portal: squash and stretch), back to 1, 1 in the gate's pull and free
export function squashOf(st) {
  if (st.id !== 'rmportal' || st.phase === 'free') return [1, 1];
  const along = 1 + 0.9 * st.k + 0.12 * Math.sin(st.t * 17) * st.k;
  return [1 / Math.sqrt(along), along];
}

// a word for the HUD's note when it happens
export const PULL_WORDS = Object.freeze({
  starwars: { drawn: 'The gate’s drawing you in', caught: 'The gate’s pulling you in! Hold boost to break free', locked: 'Caught in the gate’s gravity: it’s taking you down', broke: 'Broke free of the gate’s pull' },
  rmportal: { drawn: 'The portal’s drawing you in', caught: 'The portal’s got you!' },
});
