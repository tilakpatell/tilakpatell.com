// The duel's camera: over your shoulder, locked on the one you fight, with
// weight. It stands behind you on the line from your foe, a little to your
// right so you fill the left of the frame and they the right, further back
// the further apart you are, and looks at a point between you nearer to
// you; it follows that place on a critically damped spring (it lags a hard
// step, then settles with no swing). A drag or the right stick turns it
// round you for a moment; let go, it comes back behind. It never leaves the
// room: by a wall it swings round you the least way that clears it. A slight
// hand-held drift lives on top, none when the visitor asks for less motion.
//
// Pure maths on arrays: the training room puts it on its camera.
//
//   FRAME: { back, per, side, height, look, toward, fov, follow, aim, home } its numbers (m, s, °)
//   createDuelCamera({ reduced, wall }) → { step(me, foe, dt, { turn }) → { pos, look, fov, yaw }, state() }
//     me, foe: [x, z] the two on the floor; turn: the drag's or stick's turn this frame (radians)
//     yaw: the way it looks on the floor, the fight's (forward (sin yaw, cos yaw)): the walk's frame
//     wall: the farthest from the room's middle it may stand (m)
//   follow(x, v, target, halfLife, dt) → [x, v] one axis of the spring, exactly stepped

export const FRAME = Object.freeze({
  back: 2.7, // m behind you at the nearest
  per: 0.36, // m further back for each metre between you
  side: 1.2, // m to your right: you on the left third, never across your foe
  height: 1.72, // m above the floor: a shoulder's height, so a face is seen level
  look: 1.32, // m up the point it looks at
  toward: 0.58, // how far toward your foe that point lies (0 you, 1 them)
  fov: 50,
  follow: 0.16, // s: the spring's half-life on its place
  aim: 0.09, // and on where it looks
  home: 1.4, // s: a turn let go comes back behind you at this half-life
  swing: 0.28, // s: the half-life of its swing round you, away from a wall
});

// where it would stand for a turn `a` round you (behind you on the line from your foe, turned by a)
function placeAt(me, ux, uz, a, back, out) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const bx = ux * c + uz * s;
  const bz = -ux * s + uz * c;
  // (your right, looking at your foe along −b, is (b.z, −b.x): three's axes, where looking along +z the right is −x)
  out[0] = me[0] + bx * back + bz * FRAME.side;
  out[2] = me[1] + bz * back - bx * FRAME.side;
  return Math.hypot(out[0], out[2]);
}
const STEPS = 12; // the swings tried away from a wall, each 0.15 rad, either way

const LN2 = Math.LN2;

export function follow(x, v, target, halfLife, dt) {
  const y = (2 * LN2) / Math.max(halfLife, 1e-3);
  const d = x - target;
  const j = v + d * y;
  const e = Math.exp(-y * dt);
  return [target + e * (d + j * dt), e * (v - j * y * dt)];
}

// a smooth, seeded wander (−1…1), three sines out of step
const drift = (t, s) => (Math.sin(t * 0.83 + s) + 0.6 * Math.sin(t * 1.91 + s * 2.3) + 0.35 * Math.sin(t * 3.7 + s * 4.1)) / 1.95;

export function createDuelCamera({ reduced = false, wall = 8.1 } = {}) {
  const pos = [0, FRAME.height, 0];
  const pv = [0, 0, 0];
  const look = [0, FRAME.look, 0];
  const lv = [0, 0, 0];
  let turn = 0;
  let swing = 0;
  let sv = 0;
  let t = 0;
  let placed = false;
  const want = [0, 0, 0];
  const aim = [0, 0, 0];
  return {
    step(me, foe, dt, { turn: by = 0 } = {}) {
      t += dt;
      turn += by;
      // (a turn let go comes home behind you)
      if (!by) turn *= Math.exp((-LN2 / FRAME.home) * dt);
      let ux = me[0] - foe[0];
      let uz = me[1] - foe[1];
      const apart = Math.hypot(ux, uz) || 1;
      ux /= apart;
      uz /= apart;
      const back = FRAME.back + FRAME.per * Math.min(Math.max(apart, 1), 6);
      want[1] = FRAME.height;
      // the wall: it swings round you, the least way that clears it, on its own spring (it never cuts
      // through the room); where no swing clears, it draws in toward you and up a little
      let clear = 0;
      if (placeAt(me, ux, uz, turn, back, want) > wall) {
        clear = null;
        for (let k = 1; k <= STEPS && clear === null; k++) {
          for (const sign of swing >= 0 ? [1, -1] : [-1, 1]) {
            if (placeAt(me, ux, uz, turn + sign * k * 0.15, back, want) <= wall) {
              clear = sign * k * 0.15;
              break;
            }
          }
        }
        clear ??= 0;
      }
      if (!placed) swing = clear;
      [swing, sv] = follow(swing, sv, clear, FRAME.swing, dt);
      const r = placeAt(me, ux, uz, turn + swing, back, want);
      if (r > wall) {
        const k = (r - wall) / Math.max(r - Math.hypot(me[0], me[1]), 1e-3);
        want[0] += (me[0] - want[0]) * Math.min(k, 0.9);
        want[2] += (me[1] - want[2]) * Math.min(k, 0.9);
        want[1] += Math.min(r - wall, 1.2) * 0.5;
      }
      aim[0] = me[0] + (foe[0] - me[0]) * FRAME.toward;
      aim[1] = FRAME.look;
      aim[2] = me[1] + (foe[1] - me[1]) * FRAME.toward;
      if (!placed) {
        pos.splice(0, 3, ...want);
        look.splice(0, 3, ...aim);
        placed = true;
      }
      for (let i = 0; i < 3; i++) {
        [pos[i], pv[i]] = follow(pos[i], pv[i], want[i], FRAME.follow, dt);
        [look[i], lv[i]] = follow(look[i], lv[i], aim[i], FRAME.aim, dt);
      }
      const out = { pos: [...pos], look: [...look], fov: FRAME.fov };
      if (!reduced) {
        out.look[0] += drift(t, 1.3) * 0.012;
        out.look[1] += drift(t, 4.7) * 0.008;
        out.pos[1] += drift(t, 7.1) * 0.006;
      }
      out.yaw = Math.atan2(out.look[0] - out.pos[0], out.look[2] - out.pos[2]);
      return out;
    },
    state: () => ({ pos: [...pos], look: [...look], turn, swing }),
  };
}
