// The X-wing's wings (its S-foils): where each turns, how far, how it moves, and where what rides on it goes.
// Pure: no three.js. The page: docs/architecture/engines.md; the brief and the hinge's measurement: comment
// 7801449606 on #3001.
//
// Everything is in the file's own frame and units (public/models/galaxy/hero/xwing.glb: nose toward −z, +y up,
// port +x, starboard −x, 1.093 m a unit). The file stands shut: each side's upper wing lies flat on its lower one,
// touching along y = 0. Each wing turns about its root's inner bottom edge, along the fuselage (x ±1, y 0), so a
// side's two roots stay touching as the tips part.
//
// HINGE: { x, y, z }: the hinge line, port's (starboard's its mirror), set here alone
// foilsFor(hinge) → the four wings about a hinge line; FOILS: foilsFor(HINGE)
// FOILS: [{ id, part, side, upper, hinge, axis }]: the four wings, as src/lib/combat/shipParts.js names them, each with a
//   point on its hinge and the axis a positive angle opens it about (right-handed)
// FOIL_OPEN_DEG: how far a wing opens, chosen on the ship by eye
// FOIL_TIME, FOIL_QUICK: a full travel's seconds, and a quick shut's (a jump begun in a fight)
// foilAngle(open) → radians, for open 0 (shut) … 1 (open)
// turnAbout(p, foil, angle) → p turned with that wing
// nozzleAt(i, open, hinge), mouthAt(i, open, hinge) → { at, aft } / { at, dir }: each wing's engine nozzle and gun mouth, in FOILS' order
// travel(from, to, t, { quick }) → open, t seconds into a move: slowly away, evenly through, a small settle off the
//   stop it reaches (never past it: shut, the wings never pass through each other)
// createFoilMotion({ open }) → { open, target, moving, want(to, { quick, delay }), hold(open), step(dt) → open }: one ship's
//   wings, following what they are asked from wherever they are (`delay`: wings flying together open a beat apart)
// FOIL_CALM, createFoilWant({ calm }) → { step(dt, { state, jumping, landing }) → { to, quick } }: when the wings
//   move, from the fight's one state (runtime/hud/fightState.js), a jump and a landing
// openOf(object) → how open a ship's wings are, 0 … 1 (its userData.foils' open): the one question bolts,
//   engines, hits, breaks and other pilots' flight ask

export const FOIL_OPEN_DEG = 16;
export const FOIL_TIME = 2;
export const FOIL_QUICK = 0.6;

// The hinge line, the one place it is set: port's at (x, y), starboard's its mirror, along the fuselage through z (any
// point on the line will do: the root's middle, z 2.22 … 4.71). At the root's inner bottom edge, (1, 0), as measured;
// the ships manager is choosing between it, the middle line (0, 0) and one between, by eye. Everything on a wing (its
// nozzle, its gun's mouth, its parts' boxes) turns about it.
export const HINGE = Object.freeze({ x: 1, y: 0, z: 3.465 });
const WINGS = [
  ['upper-port', 1, true, 1],
  ['lower-port', 1, false, -1],
  ['upper-starboard', -1, true, -1],
  ['lower-starboard', -1, false, 1],
];
export const foilsFor = (hinge = HINGE) =>
  Object.freeze(WINGS.map(([id, side, upper, turn]) => Object.freeze({ id, part: `foil-${id}`, side, upper, hinge: Object.freeze([side * hinge.x, hinge.y, hinge.z]), axis: Object.freeze([0, 0, turn]) })));
export const FOILS = foilsFor(HINGE);

// each wing's engine nozzle (the bank's HERO_NOZZLES.xwing, the gas leaving down +z) and gun mouth (the barrel's front,
// the bolt leaving down −z), measured on the file, in FOILS' order: on the wing's own side, whatever the hinge
const NOZZLES = FOILS.map((f) => [1.495 * f.side, f.upper ? 0.7665 : -0.7665, 5.98]);
const MOUTHS = FOILS.map((f) => [5.15 * f.side, f.upper ? 0.497 : -0.497, -2.284]);

export const foilAngle = (open) => (Math.max(0, Math.min(1, Number.isFinite(open) ? open : 0)) * FOIL_OPEN_DEG * Math.PI) / 180;

// (Rodrigues' turn of p about the line through `hinge` along the unit `axis`)
export function turnAbout(p, { hinge, axis }, angle) {
  const v = [p[0] - hinge[0], p[1] - hinge[1], p[2] - hinge[2]];
  const [k0, k1, k2] = axis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = k0 * v[0] + k1 * v[1] + k2 * v[2];
  const cross = [k1 * v[2] - k2 * v[1], k2 * v[0] - k0 * v[2], k0 * v[1] - k1 * v[0]];
  return [0, 1, 2].map((i) => hinge[i] + v[i] * c + cross[i] * s + axis[i] * dot * (1 - c));
}
const turnWay = (d, foil, angle) => turnAbout(d, { hinge: [0, 0, 0], axis: foil.axis }, angle);

export function nozzleAt(i, open, hinge = HINGE) {
  const f = hinge === HINGE ? FOILS[i] : foilsFor(hinge)[i];
  const a = foilAngle(open);
  return { at: turnAbout(NOZZLES[i], f, a), aft: turnWay([0, 0, 1], f, a) };
}
export function mouthAt(i, open, hinge = HINGE) {
  const f = hinge === HINGE ? FOILS[i] : foilsFor(hinge)[i];
  const a = foilAngle(open);
  return { at: turnAbout(MOUTHS[i], f, a), dir: turnWay([0, 0, -1], f, a) };
}

// The move's shape, over its time: its speed ramps up over the first quarter, holds, and ramps down over the last
// quarter, so it starts slowly and runs evenly; at the stop it settles back off it a little (heavy machinery
// meeting its stop), and is still a third of its time later.
const RAMP = 0.25;
const SETTLE = 0.35; // (of the move's time)
const DIP = 0.026; // (the settle's depth: at most 1.5% of the way back)
function shape(u) {
  if (u <= 0) return 0;
  if (u < RAMP) return (u * u) / (2 * RAMP * (1 - RAMP));
  if (u <= 1 - RAMP) return (u - RAMP / 2) / (1 - RAMP);
  if (u < 1) return 1 - ((1 - u) * (1 - u)) / (2 * RAMP * (1 - RAMP));
  return 1;
}
function settle(w) {
  if (w <= 0 || w >= 1) return 0;
  return DIP * Math.sin(Math.PI * w) * (1 - w);
}

export function travel(from, to, t, { quick = false } = {}) {
  const span = Math.abs(to - from);
  if (!(span > 0)) return to;
  const time = (quick ? FOIL_QUICK : FOIL_TIME) * Math.max(0.25, span);
  const u = t / time;
  if (u < 1) return from + (to - from) * shape(u);
  return to - (to - from) * settle((u - 1) / SETTLE);
}

export function createFoilMotion({ open = 0 } = {}) {
  let from = open;
  let target = open;
  let t = Infinity;
  let quick = false;
  const m = {
    open,
    get target() {
      return target;
    },
    get moving() {
      return m.open !== target || t < (quick ? FOIL_QUICK : FOIL_TIME) * Math.max(0.25, Math.abs(target - from)) * (1 + SETTLE);
    },
    want(to, { quick: fast = false, delay = 0 } = {}) {
      const next = Math.max(0, Math.min(1, Number.isFinite(to) ? to : 0));
      if (next === target && fast === quick) return;
      from = m.open;
      target = next;
      quick = fast;
      t = -Math.max(0, delay);
    },
    hold(at) {
      m.open = from = target = Math.max(0, Math.min(1, Number.isFinite(at) ? at : 0));
      t = Infinity;
    },
    step(dt) {
      t += Math.max(0, Number.isFinite(dt) ? dt : 0);
      m.open = t <= 0 ? from : travel(from, target, t, { quick });
      return m.open;
    },
  };
  return m;
}

// When the wings move (the ships manager, 2026-12-17): open from `alert` (and in a fight or a critical one), shut only
// after FOIL_CALM seconds of `calm`, so an enemy that comes and goes does not flap them; always shut for a jump
// (quickly, as it begins) and to land. `down` leaves them as they were. Boost changes nothing.
export const FOIL_CALM = 10;
const OPEN_IN = new Set(['alert', 'fight', 'critical']);
export function createFoilWant({ calm = FOIL_CALM } = {}) {
  let to = 0;
  let quiet = 0;
  let hurry = false; // (a jump begun with them open: quick for the whole jump)
  return {
    step(dt, { state = 'calm', jumping = false, landing = false } = {}) {
      const d = Math.max(0, Number.isFinite(dt) ? dt : 0);
      hurry = Boolean(jumping) && (hurry || to > 0);
      if (jumping || landing) {
        to = 0;
        quiet = calm;
        return { to, quick: hurry };
      }
      if (OPEN_IN.has(state)) {
        to = 1;
        quiet = 0;
      } else if (state === 'calm') {
        quiet += d;
        if (quiet >= calm) to = 0;
      }
      return { to, quick: false };
    },
  };
}

export function openOf(object) {
  const v = object?.userData?.foils?.open;
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}
