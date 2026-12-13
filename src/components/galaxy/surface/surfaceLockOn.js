// The lock-on on a galaxy surface (lib/combat/lockOn.js on this world's
// things), beside scene.js, which is past its size. While it's on, the
// camera turns onto the one you're squared up to (scene.js's state.lock,
// the nearest in front: strokes home on it), so the reticle stays on them
// as you walk round. The Lock button and L toggle it (Tab is the crewmate
// swap here); on a coarse pointer it's on by itself while a hostile lock
// is within 14 m, and then turns the camera only while you aim (firing,
// down the sights, or just fired: `aiming`), so it helps a hand that's
// aiming and never aims for one that isn't (lane E's check, the living
// cast's: docs/superpowers/evidence/living-cast/bench/foot.mjs). The page
// hears { type: 'lockOn', on } when it changes, for the button.
//
//   createSurfaceLockOn({ coarse, emit }) → { on, toggle(), step(state, at, dt, { aiming }) }
//     `state` the scene's (its lock, its camera's yaw, its phase), `at`
//     where you are ({ x, z }).

import { createLockOn, turnTo, yawToward } from '../../../lib/combat/lockOn';

// (this camera's yaw looks along (sin, cos), as scene.js's pickLock measures it)
const forward = (yaw) => [Math.sin(yaw), Math.cos(yaw)];

export function createSurfaceLockOn({ coarse = false, emit = () => {} } = {}) {
  const l = createLockOn({ coarse });
  let was = false;
  const tell = () => {
    if (l.on === was) return;
    was = l.on;
    emit({ type: 'lockOn', on: l.on });
  };
  return {
    get on() {
      return l.on;
    },
    toggle() {
      l.toggle();
      tell();
    },
    step(state, at, dt, { aiming = true } = {}) {
      const t = state.phase === 'walk' && state.lock && !state.lock.down ? state.lock : null;
      const q = t?.holder.position;
      l.step({ near: q && t.hostile ? Math.hypot(q.x - at.x, q.z - at.z) : Infinity });
      tell();
      // (one chosen by hand turns the camera as asked; one that came on by itself helps
      // only a hand that's aiming, never aims for one that isn't: the living cast's rule)
      if (l.on && q && (l.byHand || aiming)) state.cam.yaw = turnTo(state.cam.yaw, yawToward(at, q, forward), dt);
    },
  };
}
