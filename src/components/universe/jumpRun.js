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
// closing back.
//
//   createJumpRun({ length }) → {
//     start(ship, nose, { pace, first }), launching, done, k (how far through the launch),
//     step(dt) → the ship where the launch has it, on top of the way it had (its speed, for the speed feel; on at it once done)
//     view(v, { first }) → the camera held where the launch found it (from behind), else v
//     dropIn(wait), dropAfter(wait), stepDrop(dt), shape(group, nose) (the model's stretch and thinness),
//     look ({ stretch, thin, fov, shake }), clear() }

import * as THREE from 'three';
import { dropAt, launchAt, launchTime } from '../../lib/flight/jump';

const _fwd = new THREE.Vector3();
const _eye = new THREE.Vector3();

export function createJumpRun({ length = 1 } = {}) {
  let launch = null; // { t, dur, pace, first, from, nose, eye, dist, k }
  let drop = null; // { t }
  let shaped = false; // (the model last drawn stretched: put back to size once it isn't)
  const look = { stretch: 1, thin: 1, fov: 0, shake: 0 };
  const rest = () => Object.assign(look, { stretch: 1, thin: 1, fov: 0, shake: 0 });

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
    start(ship, nose, { pace = 0, first = false } = {}) {
      launch = { t: 0, dur: launchTime(pace), pace, first, from: { ...ship }, v0: Math.max(0, ship.speed || 0), nose: [...nose], eye: null, dist: null, k: 0 };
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
      // (the way it had on as well, so a ship at speed never slows into it;
      // and on at its last speed past the flash, till the page's peak: never stopped under it)
      const d = (a.go + a.speed * Math.max(0, l.t - l.dur)) * length + l.v0 * l.t;
      const v = a.speed * length + l.v0;
      return { ...l.from, x: l.from.x + nx * d, y: l.from.y + ny * d, z: l.from.z + nz * d, speed: v, vy: ny * v, slip: [0, 0, 0], lift: 0, rate: 0, tipRate: 0, rollRate: 0 };
    },
    // from behind, the camera stays where the launch found it (eased in, so a
    // ship already moving doesn't jolt it to a stop), looking on up the line
    // as it was; from the seat, it goes with the ship
    view(v, { first = false } = {}) {
      const l = launch;
      if (!l || first || !v?.quat) return v;
      _fwd.set(0, 0, -1).applyQuaternion(v.quat);
      l.dist ??= v.dist;
      _eye.copy(v.target).addScaledVector(_fwd, -v.dist);
      l.eye ??= _eye.clone();
      _eye.lerp(l.eye, look.hold ?? 0);
      return { ...v, target: _eye.clone().addScaledVector(_fwd, l.dist), dist: l.dist };
    },
    // out, `wait` s on (the page's tunnel clearing: timeline.js's clearAfter),
    // drawn long under it till then
    dropIn(wait = 0) {
      launch = null;
      drop = { t: -Math.max(0, wait || 0) };
      const d = dropAt(0);
      Object.assign(look, { stretch: d.stretch, thin: d.thin, fov: d.fov, shake: 0 });
    },
    // not before `wait` s from now (a tunnel held on: begun under it, it starts again)
    dropAfter(wait = 0) {
      if (drop) drop.t = Math.min(drop.t, -Math.max(0, wait || 0));
    },
    stepDrop(dt) {
      if (!drop) return;
      drop.t += Math.max(0, dt) || 0;
      const d = dropAt(Math.max(0, drop.t));
      Object.assign(look, { stretch: d.stretch, thin: d.thin, fov: d.fov, shake: 0 });
      if (d.done) {
        drop = null;
        rest();
      }
    },
    // the model drawn out along its nose (its local z), the nose kept where
    // it is so the streak trails behind; back to size once it's over
    shape(group, nose) {
      const on = Boolean(launch || drop) && (look.stretch !== 1 || look.thin !== 1);
      if (on) {
        group.scale.set(look.thin, look.thin, look.stretch);
        const back = ((look.stretch - 1) * length) / 2;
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
