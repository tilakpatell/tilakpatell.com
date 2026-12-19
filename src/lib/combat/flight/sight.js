// The player's targeting, one per map (the universe's scene.js and the
// galaxy's): what the guns are locked on to, where to shoot to meet it,
// whether a shot now bends all the way onto it, whether the nose follows
// it, the bend and the nudge themselves, a tap's pick, and the camera's
// lean toward it. targeting.js holds the rules; this is them run each
// frame the way both scenes ran them. Pure (no three.js, no DOM).
//
// It writes its answers onto the scene's own `state` (lock, cycle,
// lockTarget, trackable, lead, hot), where they always were: the HUD,
// powers.aim, the other pilots' tags and the browser checks read them
// there, and a tap, a pose or a check may write state.lock itself.
//
//   createSight(state) → {
//     update(ship, cands, dt, o) → ticked (a new lock this frame: the tick's sound)
//       cands: this frame's targets ({ id, at, vel, size, threat? }); o, kept by the scene:
//       { speed (a shot's, the ship's own added), life (its seconds), help() → { assist },
//         tracks(target) → bool (does the nose follow it), foes? (every foe, ungated, for find),
//         quiet? (no tick: the lock taken where none is drawn, the whole-map view),
//         device?() → 'mouse' | 'pad' | 'touch' (the hand that aims: targeting.js's HELP_BY, its cone measured
//           in the target's own apparent size;
//           named, the help is that hand's, fades past REACH, gives nothing on a slipping lock,
//           and a pad's or touch's nudge only amplifies the stick; unnamed, AIM's own cones),
//         ahead?(target) → seconds (how far this frame's fight will carry it: the scene steps its
//           targets after the sight, so the lead is taken from where it will be, at + vel × ahead;
//           the frame's fight steps, n × each, a hunter's slowed by Force Focus; none: where it is) }
//     quality() → 0…1                 how far the lead is to be trusted (a jinking target's, less)
//     inReach()                       the lead within a shot's life
//     aim(dir, ship, strength) → dir  a shot's direction, bent onto the lead while in reach
//     nudge(ship, stick, strength) → { turn, climb } | null   the stick's nudge toward it
//     friction(ship, aim, strength) → 0.6…1   how much of the stick's own turn and climb is left near the lead
//     find(id) → target | null        among the foes, then this frame's targets
//     pickAt(x, y, project, reach = 48) → id | null   the target nearest a tap, in front
//     lean(bias, ship, dt, reduced)   the camera's lean toward the lock, eased (bias: [x, y, z])
//     cands, foes                     the last update's lists
//   }
//   shotReach(w, ship, out = {}) → out   a weapon's { speed, life }, for `o`

import { AIM, aheadOnTurn, aimFriction, assist, assistAmount, convergeFrom, cycleSubtarget, dirTo, helpAt, helpCone, leadQuality, nose, sideOf, solve, track, trackNudge } from './targeting';

// seconds over which the sight filters a target's angular velocity (~5 frames at 60 Hz)
export const TURN_READ = 0.08;
// seconds ahead, at the least and the most, the sight says where the lock will be, to see how far out its reading was
export const TURN_CHECK = [0.1, 0.6];
// radians a second: the hardest turn the sight will read (the quickest fighter's nose is about three)
export const TURN_MOST = 4.5;

// milliseconds after a shot the nose follows whatever the guns are on
export const TRACK_AFTER_SHOT = 1500;

// a weapon's shot as the sight reads it (the scene's `o`, written in place):
// its speed, the ship's own forward speed added, and its seconds in flight
export function shotReach(w, ship, out = {}) {
  out.speed = AIM.bolt * w.speed + Math.max(0, ship.speed);
  out.life = AIM.life * w.life;
  return out;
}

const NONE = Object.freeze([]);

// where a target will be `secs` on along its way (into `out`); none, where it is
export function ahead(t, secs, out) {
  const k = Number.isFinite(secs) && secs > 0 ? secs : 0;
  const p = t.at;
  const v = t.vel;
  out.x = (p.x ?? p[0]) + (k && v ? (v.x ?? v[0] ?? 0) * k : 0);
  out.y = (p.y ?? p[1]) + (k && v ? (v.y ?? v[1] ?? 0) * k : 0);
  out.z = (p.z ?? p[2]) + (k && v ? (v.z ?? v[2] ?? 0) * k : 0);
  return out;
}

// the candidate with this id, or null (a loop, not find: no closure a frame)
function byId(cands, id) {
  for (let i = 0; i < cands.length; i++) if (cands[i].id === id) return cands[i];
  return null;
}

export function createSight(state) {
  let life = 0;
  let cone = null; // (the hand's help, ASSIST_BY's; null: AIM's own)
  let fade = 1; // (the help left at the lead's distance)
  let foes = NONE;
  const pt = { x: 0, y: 0, z: 0 }; // (a tap's projection, kept)
  // the T ring (targeting.js's track): kept from press to press while the
  // lock is the one the sight wrote, started again once it's lost or written
  // from outside (a tap, a pose, a check)
  const ring = [];
  let mine = null;
  // (track's options and the nose, kept: update runs every frame)
  const opts = { cycle: 0, ring };
  const aim = [0, 0, 0];
  const at = { x: 0, y: 0, z: 0 }; // (the lock's place after this frame's fight, kept)
  const coneOut = { assist: 0, edge: 0, nudge: false, friction: false }; // (the hand's cone onto this lock, kept)
  const used = { x: 0, y: 0, z: 0 }; // (the turn as far as it is trusted, for solve)
  let leadQ = 0; // (how far the lead is to be trusted, 0 to 1: sight.quality())
  // The lock's turn as the sight reads it: the turn it is in (`om`, the axis it swings its way about, radians a
  // second, eased over TURN_READ: steady through a steady turn, where the push itself goes round with the ship) and
  // the push across its way that turn is now (`acc`, for targeting.js's solve). And how far that reading is to be
  // trusted, measured the only way that counts: the sight says where the turn puts the target a shot's flight on
  // (`horizon`: the lead's own seconds, within TURN_CHECK), and when the time comes sees how far out it was (`miss`,
  // map units, eased). A steady turn is met and trusted; a jink is not; a ship shaking where it is held goes
  // nowhere, so it is trusted too.
  const turn = { id: null, vx: 0, vy: 0, vz: 0, om: { x: 0, y: 0, z: 0 }, acc: { x: 0, y: 0, z: 0 }, miss: 0, fastMiss: Infinity, samples: 0, due: -1, seen: false, checked: false, said: { x: 0, y: 0, z: 0 }, clock: 0 };
  const readTurn = (tgt, dt, horizon) => {
    const v = tgt.vel;
    const vx = v.x ?? v[0] ?? 0;
    const vy = v.y ?? v[1] ?? 0;
    const vz = v.z ?? v[2] ?? 0;
    if (turn.id !== tgt.id) {
      turn.id = tgt.id;
      turn.om.x = turn.om.y = turn.om.z = 0;
      turn.miss = 0;
      turn.fastMiss = Infinity;
      turn.samples = 0;
      turn.due = -1;
      turn.seen = false;
      turn.checked = false;
    } else if (dt > 0) {
      turn.clock += dt;
      // (its way halfway through the frame: what the frame's change is square to in a steady turn)
      const mx = (vx + turn.vx) / 2;
      const my = (vy + turn.vy) / 2;
      const mz = (vz + turn.vz) / 2;
      const m2 = mx * mx + my * my + mz * mz;
      if (m2 > 1e-9) {
        const wasSeen = turn.seen;
        const k = wasSeen ? 1 - Math.exp(-dt / TURN_READ) : 1; // (the first reading of a new lock whole, then eased)
        turn.seen = true;
        turn.samples += 1;
        const ax = (vx - turn.vx) / dt;
        const ay = (vy - turn.vy) / dt;
        const az = (vz - turn.vz) / dt;
        // (the turn that push is: v × a / |v|²)
        let ox = (my * az - mz * ay) / m2;
        let oy = (mz * ax - mx * az) / m2;
        let oz = (mx * ay - my * ax) / m2;
        const raw2 = ox * ox + oy * oy + oz * oz;
        if (raw2 > TURN_MOST * TURN_MOST) {
          const c = TURN_MOST / Math.sqrt(raw2);
          ox *= c;
          oy *= c;
          oz *= c;
        }
        const err = Math.hypot(ox - turn.om.x, oy - turn.om.y, oz - turn.om.z);
        turn.om.x += (ox - turn.om.x) * k;
        turn.om.y += (oy - turn.om.y) * k;
        turn.om.z += (oz - turn.om.z) * k;
        // Fast curvature consistency estimate: misses over a shot horizon predicted from ω residual
        if (wasSeen && turn.samples >= 2) {
          const hPred = Math.min(TURN_CHECK[1], Math.max(TURN_CHECK[0], horizon || 0.25));
          const omRes = 0.5 * err * Math.sqrt(m2) * hPred * hPred;
          turn.fastMiss = Number.isFinite(turn.fastMiss) ? turn.fastMiss + (omRes - turn.fastMiss) * 0.45 : omRes;
        }
      }
      // (no ship turns faster than this: a reading past it is noise)
      const o2 = turn.om.x * turn.om.x + turn.om.y * turn.om.y + turn.om.z * turn.om.z;
      if (o2 > TURN_MOST * TURN_MOST) {
        const c = TURN_MOST / Math.sqrt(o2);
        turn.om.x *= c;
        turn.om.y *= c;
        turn.om.z *= c;
      }
      if (turn.due >= 0 && turn.clock >= turn.due) {
        const p = tgt.at;
        const late = turn.clock - turn.due; // (the frame overshot the moment: where it was then, not now)
        const miss = Math.hypot((p.x ?? p[0]) - vx * late - turn.said.x, (p.y ?? p[1]) - vy * late - turn.said.y, (p.z ?? p[2]) - vz * late - turn.said.z);
        turn.miss = turn.checked ? turn.miss + (miss - turn.miss) * 0.6 : miss; // (the first look whole)
        turn.checked = true;
        turn.due = -1;
      }
    }
    turn.vx = vx;
    turn.vy = vy;
    turn.vz = vz;
    // (the push across its way now: om × v)
    turn.acc.x = turn.om.y * vz - turn.om.z * vy;
    turn.acc.y = turn.om.z * vx - turn.om.x * vz;
    turn.acc.z = turn.om.x * vy - turn.om.y * vx;
    if (turn.due < 0 && turn.seen) {
      const h = Math.min(TURN_CHECK[1], Math.max(TURN_CHECK[0], horizon || 0));
      aheadOnTurn(tgt.at, tgt.vel, turn.acc, h, turn.said);
      turn.due = turn.clock + h;
    }
  };
  const sight = {
    cands: NONE,
    foes: NONE,
    update(ship, cands, dt, o) {
      sight.cands = cands;
      foes = sight.foes = o.foes ?? cands;
      life = o.life;
      const was = state.lock?.id ?? null;
      if (state.lock !== mine) ring.length = 0;
      opts.cycle = state.cycle;
      opts.range = o.range;
      opts.cone = o.cone;
      opts.hold = o.hold;
      state.lock = cands.length || state.lock ? track(ship, cands, state.lock, dt, opts) : null;
      mine = state.lock;
      if (!state.lock) ring.length = 0;
      state.cycle = 0;
      const tgt = state.lock ? byId(cands, state.lock.id) : null;
      state.lockTarget = tgt;
      // (the nose follows only what the scene says it should, or one picked by hand)
      // (a friend, locked by hand to read its card, gets no help: no bend, no nudge, never hot, the nose its own)
      const friend = sideOf(tgt) === 'friend';
      state.trackable = Boolean(tgt && !friend && (o.tracks(tgt) || state.lock.manual));
      // (round its turn, where it is turning: targeting.js's solve; `q`, how far the lead is to be trusted)
      if (tgt) readTurn(tgt, dt, state.lead?.t);
      else {
        turn.id = null;
        turn.samples = 0;
        turn.checked = false;
        turn.fastMiss = Infinity;
      }
      // (a caller that names no hand gets the straight line, as it gets AIM's own cones: a power's shots, the refactor's fixtures)
      // (and only as far round the turn as the sight's own word on this target has proved right: a new lock, a
      // jink, or a way that is noise is led down the straight line, as before, until the turn has been watched)
      // (fast 3-sample angular-velocity residual removes the 0.43-0.53 s blind lead warmup,
      // while the long-horizon prediction check keeps jinking targets honestly downgraded)
      let trust = 0;
      if (tgt && o.device) {
        const fastTrust = turn.samples >= 2 && Number.isFinite(turn.fastMiss) ? leadQuality(turn.fastMiss, tgt.size) * Math.min(1, (turn.samples - 1) / 2) : 0;
        trust = turn.checked ? leadQuality(turn.miss, tgt.size) : fastTrust;
      }
      used.x = turn.acc.x * trust;
      used.y = turn.acc.y * trust;
      used.z = turn.acc.z * trust;
      state.lead = tgt ? solve(ship, o.speed, ahead(tgt, o.ahead ? o.ahead(tgt) : 0, at), tgt.vel, trust > 0 ? used : null) : null;
      const far = state.lead ? Math.hypot(state.lead.x - ship.x, state.lead.y - ship.y, state.lead.z - ship.z) : 0;
      leadQ = !state.lead ? 0 : o.device ? trust : 1; // (beside the lead, not on it: the lead is { x, y, z, t } to all who read it)
      // (the hand's cone, measured in the target's own apparent size at the lead's distance)
      cone = o.device && state.lead ? helpCone(o.device(), tgt.size, far, coneOut) : o.device ? helpCone(o.device(), 0, 1, coneOut) : null;
      // (a slipping lock gets no help; the rest less past the guns' effective reach)
      fade = friend ? 0 : !cone || !state.lead ? 1 : state.lock.out > 0 ? 0 : helpAt(far, o.reach);
      // (hot: a shot along the converged muzzle ray — or nose when no muzzle is given — bends all the way onto the lead)
      const fireDir = o.muzzle ? convergeFrom(o.muzzle, ship, o.converge ?? AIM.converge, aim) : nose(ship, aim);
      const fireFrom = o.muzzle ?? ship;
      state.hot = Boolean(state.lead && state.lead.t <= life && fade > 0 && assistAmount(fireDir, dirTo(fireFrom, state.lead), o.help().assist * fade, cone) >= 1);
      return !o.quiet && Boolean(tgt && tgt.id !== was);
    },
    // how far the lead is to be trusted, 0 to 1 (targeting.js's leadQuality): 1 on a target flying steadily, less on
    // one that jinks or one not yet watched, 0 with no lead. For the pip's drawing: the help is the hand's cone whatever it says.
    quality() {
      return leadQ;
    },
    inReach() {
      return Boolean(state.lead && state.lead.t <= life);
    },
    aim(dir, ship, strength) {
      return sight.inReach() && fade > 0 ? assist(dir, dirTo(ship, state.lead), strength * fade, cone) : dir;
    },
    nudge(ship, stick, strength) {
      if (cone && (!cone.nudge || !(fade > 0))) return null; // (a mouse's hand is its own; a slipping lock or one out of reach, none)
      return state.trackable && sight.inReach() ? trackNudge(ship, state.lead, strength * fade, stick, Boolean(cone)) : null;
    },
    // how much of the stick's own turn and climb is left near the lead (targeting.js's aimFriction), 1 with no lead in reach or for a pad or touch
    friction(ship, aim, strength) {
      if (cone && !cone.friction) return 1; // (a mouse's only: a pad's and touch's cones carry the nudge)
      return sight.inReach() && fade > 0 && state.trackable ? aimFriction(nose(ship, aim), dirTo(ship, state.lead), cone, strength * fade) : 1;
    },
    find(id) {
      if (id === null || id === undefined) return null;
      return foes.find((c) => c.id === id) ?? sight.cands.find((c) => c.id === id) ?? null;
    },
    cycleSubtarget(parts, dir = 1) {
      const id = cycleSubtarget(parts, state.lock?.id ?? null, dir);
      if (id === null) return null;
      state.lock = { id, manual: true, out: 0 };
      mine = state.lock;
      const tgt = byId(parts, id) ?? byId(sight.cands, id) ?? byId(foes, id);
      state.lockTarget = tgt;
      return tgt ?? { id };
    },
    pickAt(px, py, project, reach = 48) {
      let best = null;
      for (const c of sight.cands) {
        project(c.at.x, c.at.y, c.at.z, pt);
        const d = Math.hypot(px - pt.x, py - pt.y);
        if (pt.z > 0.3 && d <= reach && (!best || d < best.d)) best = { id: c.id, d };
      }
      return best?.id ?? null;
    },
    lean(bias, ship, dt, reduced) {
      const tgt = state.lockTarget;
      let bx = 0;
      let by = 0;
      let bz = 0;
      if (tgt && !reduced) {
        const vx = tgt.at.x - ship.x;
        const vy = tgt.at.y - ship.y;
        const vz = tgt.at.z - ship.z;
        const l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        const k = Math.min(0.3, l * 0.08) / l;
        bx = vx * k;
        by = vy * k;
        bz = vz * k;
      }
      const ease = 1 - Math.exp(-dt * 3);
      bias[0] += (bx - bias[0]) * ease;
      bias[1] += (by - bias[1]) * ease;
      bias[2] += (bz - bias[2]) * ease;
    },
  };
  return sight;
}
