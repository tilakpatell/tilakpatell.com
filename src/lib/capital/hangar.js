// A capital ship's hangar: the fighter the player launches in, flies while the ship fights on under
// its own command, and lands back in the bay. Pure, no three.js; the bay's mouth and axis are in the
// ship's frame, and the scene hands in the fighter's pose in that frame.
//
//   BAY: the launch's and the landing's numbers (seconds, metres, metres a second, radians)
//   createBay({ fighters = 1 }) → bay: { phase, ready, at, fighters }
//     phase: 'docked' | 'launching' | 'flying' | 'landing'; `ready` the fighters left in the bay
//   launch(bay, now, { hangar = true }) → { bay, ok, why }
//     from 'docked' with a fighter ready and the hangar working; 'launching' for BAY.launch seconds,
//     then flying (stepBay). The ship is under its own command from the moment you leave the bridge.
//   landingOk(mouth, fighter) → { ok, why }
//     mouth: { at: [x, y, z], axis: [x, y, z] (out of the bay, unit), width, height }; fighter: { at, velocity }.
//     In the funnel before the mouth (within BAY.reach along the axis and inside the mouth's size widened
//     by BAY.flare with the distance), flying in (against the axis, within BAY.cone of it) and under BAY.slow.
//   land(bay, now, mouth, fighter, { hangar = true }) → { bay, ok, why }   'flying' to 'landing'
//   stepBay(bay, now) → bay   'launching' becomes 'flying', 'landing' becomes 'docked' when their time is up
//   commandOf(bay) → 'player' | 'ship'   who flies the capital ship: the ship's own command unless docked

export const BAY = Object.freeze({ launch: 4, land: 6, reach: 600, flare: 0.25, cone: 0.35, slow: 60 });

export const createBay = ({ fighters = 1 } = {}) => ({ phase: 'docked', ready: Math.max(0, fighters | 0), at: 0, fighters: Math.max(0, fighters | 0) });

export function launch(bay, now, { hangar = true } = {}) {
  if (bay.phase !== 'docked') return { bay, ok: false, why: 'out' };
  if (!hangar) return { bay, ok: false, why: 'hangar' };
  if (bay.ready < 1) return { bay, ok: false, why: 'empty' };
  return { bay: { ...bay, phase: 'launching', ready: bay.ready - 1, at: now }, ok: true, why: null };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export function landingOk(mouth, fighter) {
  const off = sub(fighter.at, mouth.at);
  const along = dot(off, mouth.axis);
  if (along < 0 || along > BAY.reach) return { ok: false, why: 'far' };
  const side = sub(off, mouth.axis.map((v) => v * along));
  const widen = 1 + (BAY.flare * along) / Math.max(1, mouth.width);
  // (the side off the axis read against the mouth's half width and half height, the larger of the two shares)
  const up = Math.abs(side[1]);
  const across = Math.hypot(side[0], side[2]);
  if (across > (mouth.width / 2) * widen || up > (mouth.height / 2) * widen) return { ok: false, why: 'wide' };
  const speed = len(fighter.velocity);
  if (speed > BAY.slow) return { ok: false, why: 'fast' };
  if (speed > 1e-6 && -dot(fighter.velocity, mouth.axis) / speed < Math.cos(BAY.cone)) return { ok: false, why: 'angle' };
  return { ok: true, why: null };
}

export function land(bay, now, mouth, fighter, { hangar = true } = {}) {
  if (bay.phase !== 'flying') return { bay, ok: false, why: 'docked' };
  if (!hangar) return { bay, ok: false, why: 'hangar' };
  const can = landingOk(mouth, fighter);
  if (!can.ok) return { bay, ok: false, why: can.why };
  return { bay: { ...bay, phase: 'landing', at: now }, ok: true, why: null };
}

export function stepBay(bay, now) {
  if (bay.phase === 'launching' && now - bay.at >= BAY.launch) return { ...bay, phase: 'flying', at: now };
  if (bay.phase === 'landing' && now - bay.at >= BAY.land) return { ...bay, phase: 'docked', ready: Math.min(bay.fighters, bay.ready + 1), at: now };
  return bay;
}

export const commandOf = (bay) => (bay.phase === 'docked' ? 'player' : 'ship');
