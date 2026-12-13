// The docent’s round of the hall of roles (home/experience/docent.js draws
// it): from alcove to alcove up the nave, oldest first, a stop at each to
// face its diorama, on to the crossing and back to the first. It keeps to
// the nave, never hurries, and when you come near it stops where it is and
// turns to you; it does not come on while you stand in its way. Pure.
//
//   DOCENT = { speed, turn, near, clear }: metres a second, radians a second, how near you are greeted, how
//     near it will come to you
//   tourOf(museum) → [{ x, z, fx, fz, wait }]: where it stands, what it faces there and for how long
//     (home/experience.js’s museumOf: its alcoves and its crossing)
//   startTour(stops) → state { i, phase: 'wait' | 'go' | 'greet', left, x, z, yaw, moving }
//   stepTour(state, dt, stops, me?) → state (the same object): me, who walks ({ x, z }), or null
//   yawTo(dx, dz) → the yaw that faces that way (a model’s front at +z: facing (sin yaw, cos yaw))
//   WATCH: metres from it within which you are taken to be watching it
//   shownTo(state, stops, me?) → the stop it is showing you, or −1: it stands at its stop (waiting there, or
//     turned to you there), and you are in the hall within WATCH of it (the tour followed, a thing to do:
//     home/experienceScene.js reports each alcove’s stop as `tour-<i>`)

export const DOCENT = Object.freeze({ speed: 1.3, turn: 2.6, near: 2.8, clear: 1.3 });
const STAND = 3.3; // metres out from the spine where it stands before an alcove

export const WATCH = 7;
const AT = 0.25; // metres from its stop it is taken to be standing at it

export const yawTo = (dx, dz) => Math.atan2(dx, dz);

export function shownTo(state, stops, me = null) {
  if (!me || me.room !== 'hall' || state.phase === 'go') return -1;
  const s = stops[state.i];
  if (Math.hypot(s.x - state.x, s.z - state.z) > AT) return -1;
  return Math.hypot(me.x - state.x, me.z - state.z) <= WATCH ? state.i : -1;
}

export function tourOf({ alcoves, crossing }) {
  const stops = alcoves.map((a) => ({ x: a.sx * STAND, z: a.zc - 0.4, fx: a.x, fz: a.z, wait: 7 }));
  // (the crossing, looking on to the screen’s door; then back down the nave’s middle to the first)
  stops.push({ x: 1.6, z: crossing.z + 1.5, fx: 0, fz: crossing.z0 - 6, wait: 4 });
  return stops;
}

export function startTour(stops) {
  const s = stops[0];
  return { i: 0, phase: 'wait', left: s.wait, x: s.x, z: s.z, yaw: yawTo(s.fx - s.x, s.fz - s.z), moving: 0 };
}

// an angle brought into −π…π
function wrap(a) {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
// yaw eased towards `to` by at most `step`, the short way round
const turned = (yaw, to, step) => wrap(yaw + Math.max(-step, Math.min(step, wrap(to - yaw))));

export function stepTour(state, dt, stops, me = null) {
  const s = stops[state.i];
  const far = me ? Math.hypot(me.x - state.x, me.z - state.z) : Infinity;
  state.moving = 0;
  if (far < DOCENT.near) {
    // you are here: it stops and turns to you, and its round waits
    state.phase = 'greet';
    state.yaw = turned(state.yaw, yawTo(me.x - state.x, me.z - state.z), DOCENT.turn * dt);
    return state;
  }
  if (state.phase === 'greet') state.phase = Math.hypot(s.x - state.x, s.z - state.z) < 1e-3 ? 'wait' : 'go';
  if (state.phase === 'wait') {
    state.yaw = turned(state.yaw, yawTo(s.fx - state.x, s.fz - state.z), DOCENT.turn * dt);
    state.left -= dt;
    if (state.left <= 0) {
      state.i = (state.i + 1) % stops.length;
      state.phase = 'go';
    }
    return state;
  }
  const dx = s.x - state.x;
  const dz = s.z - state.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) {
    state.x = s.x;
    state.z = s.z;
    state.phase = 'wait';
    state.left = s.wait;
    return state;
  }
  const want = yawTo(dx, dz);
  state.yaw = turned(state.yaw, want, DOCENT.turn * dt);
  // (it rolls once it has turned most of the way, and slows into its stop)
  if (Math.abs(wrap(want - state.yaw)) > 0.5) return state;
  const step = Math.min(d, Math.min(DOCENT.speed, d * 2 + 0.15) * dt);
  const nx = state.x + (dx / d) * step;
  const nz = state.z + (dz / d) * step;
  // (you in its way: it waits for you to go by)
  if (me && Math.hypot(me.x - nx, me.z - nz) < DOCENT.near + 0.2 && Math.hypot(me.x - nx, me.z - nz) < far) return state;
  state.x = nx;
  state.z = nz;
  state.moving = step / Math.max(dt, 1e-6);
  return state;
}
