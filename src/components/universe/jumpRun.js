// The universe map's jump, flown: the launch the scene plays before the
// page's overlay joins at its flash, and the drop out at the far end, on
// the map's own ship and camera (lib/flight/jump.js is the law, the same as
// the galaxy's). Kept beside scene.js, which is far past its size; it knows
// the ship as numbers and the camera as the scene's view ({ target, quat,
// dist }, applyView's), and nothing else of the map.
//
// The launch, from behind (the chase camera): the camera stays where it was
// as the ship goes on up the line alone, drawn out long and thin into a
// streak, a dot at the vanishing point, and the flash. From the seat (the
// cockpit) the camera goes with it and the lens opens (the scene adds
// `look.fov`). Either way it goes along its nose, through nothing (a jump
// meets no rock: fly()'s steps leave the solids out while it's on).
// Coming out (`dropIn`): drawn long and snapping to its size, the lens
// closing back; or, out of a crew's door (`glide`), out of the far mouth
// short of its park, coasting onto it (lib/flight/jump.js's glideAt): from
// behind it's the model that's moved, the camera on the park; from the seat
// only the lens.
//
//   createJumpRun({ length }) → {
//     start(ship, nose, { pace, first }), launching, done, k (how far through the launch),
//     step(dt) → the ship where the launch has it, on top of the way it had (its speed, for the speed feel; on at it once done)
//     view(v, { first }) → the camera held where the launch found it (from behind), else v
//     dropIn(wait, { glide, first }), dropAfter(wait), dropNow(), stepDrop(dt), shape(group, nose) (the model's stretch, thinness and glide),
//     look ({ stretch, thin, fov, shake, back }), clear() }

import * as THREE from 'three';
import { dropAt, glideAt, launchAt, launchTime } from '../../lib/flight/jump';
import { fromAngles, slerp, toAngles } from '../../lib/flight/orient';

const _eye = new THREE.Vector3();
const _nose = new THREE.Vector3();

export function createJumpRun({ length = 1 } = {}) {
  let launch = null; // { t, dur, pace, first, length, from, v0, nose, q0, q1, targetHeading, targetPitch, primed, dist, k }
  let drop = null; // { t, glide, first, told, length }
  let shaped = false; // (the model last drawn stretched: put back to size once it isn't)
  const _launchEye = new THREE.Vector3();
  const _launchQuat = new THREE.Quaternion();
  const _launchFwd = new THREE.Vector3();
  const _view = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const look = { stretch: 1, thin: 1, fov: 0, shake: 0, back: 0 };
  const rest = () => Object.assign(look, { stretch: 1, thin: 1, fov: 0, shake: 0, back: 0 });
  // the drop's look, t s after the tunnel's opening (under it, as it begins)
  const dropLook = (t) => {
    if (drop.glide) {
      const g = glideAt(t);
      Object.assign(look, { stretch: 1, thin: 1, fov: g.fov, shake: 0, back: drop.first ? 0 : g.back });
      return g.done;
    }
    const d = dropAt(t);
    Object.assign(look, { stretch: d.stretch, thin: d.thin, fov: d.fov, shake: 0, back: drop.first ? 0 : d.back });
    return d.done;
  };

  return {
    look,
    get launching() {
      return Boolean(launch);
    },
    get done() {
      return Boolean(launch && launch.k >= 1);
    },
    get dropping() {
      return Boolean(drop);
    },
    get k() {
      return launch ? launch.k : 0;
    },
    start(ship, nose, { pace = 0, first = false, length: shipLength } = {}) {
      const len = shipLength > 0 ? shipLength : length;
      const [nx, ny, nz] = nose;
      const targetPitch = Math.asin(Math.max(-1, Math.min(1, ny)));
      const targetHeading = Math.hypot(nx, nz) > 1e-6 ? Math.atan2(-nx, -nz) : (ship.heading || 0);
      const q0 = fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0);
      const q1 = fromAngles(targetHeading, targetPitch, 0);
      launch = { t: 0, dur: launchTime(pace), pace, first, length: len, from: { ...ship }, v0: Math.max(0, ship.speed || 0), nose: [...nose], q0, q1, targetHeading, targetPitch, primed: false, dist: 1, k: 0 };
      drop = null;
      rest();
    },
    step(dt) {
      const l = launch;
      if (!l) return null;
      l.t += Math.max(0, dt) || 0;
      const a = launchAt(l.t, l.dur, l);
      l.k = a.k;
      Object.assign(look, { stretch: a.stretch, thin: a.thin, fov: a.fov, shake: a.shake, hold: a.hold });
      const [nx, ny, nz] = l.nose;
      const len = l.length;
      // (the way it had on as well, so a ship at speed never slows into it;
      // and on at its last speed past the flash, till the page's peak: never stopped under it)
      const d = (a.go + a.speed * Math.max(0, l.t - l.dur)) * len + l.v0 * l.t;
      const v = a.speed * len + l.v0;
      const settle = a.hold;
      const angles =
        settle >= 1
          ? { heading: l.targetHeading, pitch: l.targetPitch, bank: 0 }
          : settle <= 0
          ? { heading: l.from.heading || 0, pitch: l.from.pitch || 0, bank: l.from.bank || 0 }
          : toAngles(slerp(l.q0, l.q1, settle));
      return {
        ...l.from,
        ...angles,
        x: l.from.x + nx * d,
        y: l.from.y + ny * d,
        z: l.from.z + nz * d,
        speed: v,
        vy: ny * v,
        slip: [0, 0, 0],
        lift: 0,
        rate: 0,
        tipRate: 0,
        rollRate: 0,
        lean: (l.from.lean || 0) * (1 - settle),
        leanV: 0,
      };
    },
    // from behind, the camera glides smoothly along the entry velocity vector
    // as the ship holds taut then lunges into lightspeed; from the seat, it goes with the ship
    view(v, { first = false } = {}) {
      const l = launch;
      if (!l || first || !v?.quat) return v;
      if (!l.primed) {
        l.primed = true;
        l.dist = v.dist;
        _launchQuat.copy(v.quat);
        _launchFwd.set(0, 0, -1).applyQuaternion(_launchQuat);
        _launchEye.copy(v.target).addScaledVector(_launchFwd, -l.dist);
      }
      const k = l.dur > 0 ? Math.min(1, l.t / l.dur) : 1;
      const glide = l.v0 * l.dur * (k - 0.35 * k * k) + l.v0 * 0.3 * Math.max(0, l.t - l.dur);
      _nose.set(l.nose[0], l.nose[1], l.nose[2]);
      _eye.copy(_launchEye).addScaledVector(_nose, glide);
      _view.target.copy(_eye).addScaledVector(_launchFwd, l.dist);
      _view.quat.copy(_launchQuat);
      _view.dist = l.dist;
      return _view;
    },
    // out, `wait` s on (the page's tunnel clearing: timeline.js's clearAfter),
    // drawn long under it till then (or, gliding, short of its park)
    dropIn(wait = 0, { glide = false, first = false, length: shipLength } = {}) {
      const len = shipLength > 0 ? shipLength : length;
      launch = null;
      drop = { t: -Math.max(0, wait || 0), glide, first, told: false, length: len };
      dropLook(0);
    },
    // not before `wait` s from now (a tunnel held on: begun under it, it
    // starts again), unless the overlay's said it's out already
    dropAfter(wait = 0) {
      if (drop && !drop.told) drop.t = Math.min(drop.t, -Math.max(0, wait || 0));
    },
    // now: the overlay's said its way out has begun (jumps/styles.js's
    // onExit), and a sky made late doesn't start it again
    dropNow() {
      if (!drop) return;
      drop.t = Math.max(drop.t, 0);
      drop.told = true;
    },
    stepDrop(dt, opts = null) {
      if (!drop) return;
      if (opts && typeof opts.first === 'boolean') drop.first = opts.first;
      drop.t += Math.max(0, dt) || 0;
      if (dropLook(Math.max(0, drop.t))) {
        drop = null;
        rest();
      }
    },
    // the model drawn out along its nose (its local z), the nose kept where
    // it is so the streak trails behind, and set back along it as it glides
    // out; back to size, and on its place, once it's over
    shape(group, nose) {
      const on = Boolean(launch || drop) && (look.stretch !== 1 || look.thin !== 1 || look.back > 0);
      if (on) {
        const len = launch?.length ?? drop?.length ?? length;
        group.scale.set(look.thin, look.thin, look.stretch);
        const back = ((look.stretch - 1) * len) / 2 + look.back * len;
        group.position.x -= nose[0] * back;
        group.position.y -= nose[1] * back;
        group.position.z -= nose[2] * back;
        shaped = true;
      } else if (shaped) {
        group.scale.setScalar(1);
        shaped = false;
      }
    },
    clear() {
      launch = drop = null;
      rest();
    },
  };
}
