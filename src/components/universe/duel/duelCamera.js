// The duel's camera: over your shoulder, locked on the one you fight, with
// weight. It stands behind you and turned round to your right, off the line
// from your foe (a three-quarter view), so you fill the left of the frame and
// they the right and neither hides the other, further back
// the further apart you are, and looks at a point between you nearer to
// you; it follows that place on a critically damped spring (it lags a hard
// step, then settles with no swing). A drag or the right stick turns it
// round you for a moment; let go, it comes back behind. It never leaves the
// room: by a wall it swings round you the least way that clears it. A slight
// hand-held drift lives on top, none when the visitor asks for less motion.
// Blows nudge it: a clash closes the lens a touch and lets it open again, the
// Force dollies it in or back, each a critically damped kick that settles
// with no swing; a finisher turns it round the two and draws it in until the
// blow is done. With less motion asked for, none of these move it.
//
// Pure maths on arrays: the training room puts it on its camera.
//
//   FRAME: { back, per, side, angle, height, look, toward, fov, follow, aim, home, swing, kick, finisher } its numbers (m, s, °)
//   createDuelCamera({ reduced, wall }) → { step(me, foe, dt, { turn }) → { pos, look, fov, yaw }, nudge({ dolly, zoom }),
//     frame(kind, on), state() }
//     nudge: dolly (m, + back) and zoom (°, + wider) at the kick's height; frame('finisher', on) the finisher's framing
//     me, foe: [x, z] the two on the floor; turn: the drag's or stick's turn this frame (radians)
//     yaw: the walk's frame on the floor, the fight's (forward (sin yaw, cos yaw)): toward your foe, turned by a drag
//     wall: the farthest from the room's middle it may stand (m)
//   follow(x, v, target, halfLife, dt) → [x, v] one axis of the spring, exactly stepped

export const FRAME = Object.freeze({
  back: 2.6, // m behind you at the nearest
  per: 0.3, // m further back for each metre between you
  side: 0.9, // m to your right
  // rad it stands turned round you to your right, off the line from your foe: a three-quarter view, so
  // the two stand 12° to 20° apart in the picture at any distance and neither hides the other (straight
  // behind, close, you cover them)
  angle: 0.45,
  height: 1.72, // m above the floor: a shoulder's height, so a face is seen level
  look: 1.32, // m up the point it looks at
  toward: 0.58, // how far toward your foe that point lies (0 you, 1 them)
  fov: 50,
  follow: 0.16, // s: the spring's half-life on its place
  aim: 0.09, // and on where it looks
  home: 1.4, // s: a turn let go comes back behind you at this half-life
  swing: 0.28, // s: the half-life of its swing round you, away from a wall
  kick: 0.11, // s: the half-life of a nudge's spring, kicked and let settle home
  // the finisher's framing: turned this far further round the two (rad), drawn in to this share of its way
  // back, the lens closed by this much (°), on a spring of this half-life (s)
  finisher: Object.freeze({ turn: 0.6, near: 0.72, fov: -6, half: 0.32 }),
  bind: Object.freeze({ turn: 0.46, near: 0.62, fov: -8, half: 0.28 }),
});
const KICK_PEAK = Math.E * ((2 * Math.LN2) / FRAME.kick); // a velocity of KICK_PEAK × h peaks at h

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
  let dolly = 0;
  let dv = 0;
  let zoom = 0;
  let zv = 0;
  let fin = 0;
  let fv = 0;
  let finWant = 0;
  let bnd = 0;
  let bv = 0;
  let bndWant = 0;
  return {
    nudge({ dolly: d = 0, zoom: z = 0 } = {}) {
      if (reduced) return;
      dv += d * KICK_PEAK;
      zv += z * KICK_PEAK;
    },
    frame(kind, on) {
      if (kind === 'finisher') finWant = on && !reduced ? 1 : 0;
      if (kind === 'bind') bndWant = on && !reduced ? 1 : 0;
    },
    step(me, foe, dt, { turn: by = 0 } = {}) {
      t += dt;
      [dolly, dv] = follow(dolly, dv, 0, FRAME.kick, dt);
      [zoom, zv] = follow(zoom, zv, 0, FRAME.kick, dt);
      [fin, fv] = follow(fin, fv, finWant, FRAME.finisher.half, dt);
      [bnd, bv] = follow(bnd, bv, bndWant, FRAME.bind.half, dt);
      turn += by;
      // (a turn let go comes home behind you)
      if (!by) turn *= Math.exp((-LN2 / FRAME.home) * dt);
      let ux = me[0] - foe[0];
      let uz = me[1] - foe[1];
      const apart = Math.hypot(ux, uz) || 1;
      ux /= apart;
      uz /= apart;
      const back = (FRAME.back + FRAME.per * Math.min(Math.max(apart, 1), 6)) * (1 - (1 - FRAME.finisher.near) * fin) * (1 - (1 - FRAME.bind.near) * bnd) + dolly;
      want[1] = FRAME.height;
      // the wall: it swings round you, the least way that clears it, on its own spring (it never cuts
      // through the room); where no swing clears, it draws in toward you and up a little
      let clear = 0;
      const round = turn + FRAME.angle + FRAME.finisher.turn * fin + FRAME.bind.turn * bnd;
      if (placeAt(me, ux, uz, round, back, want) > wall) {
        clear = null;
        for (let k = 1; k <= STEPS && clear === null; k++) {
          for (const sign of swing >= 0 ? [1, -1] : [-1, 1]) {
            if (placeAt(me, ux, uz, round + sign * k * 0.15, back, want) <= wall) {
              clear = sign * k * 0.15;
              break;
            }
          }
        }
        clear ??= 0;
      }
      if (!placed) swing = clear;
      [swing, sv] = follow(swing, sv, clear, FRAME.swing, dt);
      const r = placeAt(me, ux, uz, round + swing, back, want);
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
      const out = { pos: [...pos], look: [...look], fov: FRAME.fov + zoom + FRAME.finisher.fov * fin + FRAME.bind.fov * bnd };
      if (!reduced) {
        out.look[0] += drift(t, 1.3) * 0.012;
        out.look[1] += drift(t, 4.7) * 0.008;
        out.pos[1] += drift(t, 7.1) * 0.006;
      }
      // (the walk's frame is the lock's, not the view's: forward is toward your foe, turned by a drag)
      out.yaw = Math.atan2(-(ux * Math.cos(turn) + uz * Math.sin(turn)), -(-ux * Math.sin(turn) + uz * Math.cos(turn)));
      return out;
    },
    state: () => ({ pos: [...pos], look: [...look], turn, swing, dolly, zoom, finisher: fin }),
  };
}
