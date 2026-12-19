// The camera walking a ship (./falconWalk.js's): over the right shoulder of the one who walks or out of their eyes,
// on P, kept for the visit (lib/viewMode.js's keptView and keepView, so it holds across rooms, ladders, seats and
// ships); the arm kept out of the rooms' walls and what stands in them (lib/three/camera/tightArm.js, cast by the rooms'
// own line test, lib/rooms/walker.js's lineClear): 2.15 m in the Falcon's hold, 1.35 m everywhere else and all through
// the RV, pulled in at once on a wall, to the eyes when squeezed under minDist (0.45 m, the RV's 0.40 m) and back out
// past TIGHT.squeeze; under the ceiling by 0.14 m and over the floor by 0.18 m. A thing you work (./activities.js) gives
// a shot of its own, eased to and from in a quarter of a second; up and down a ladder the camera is at the eyes. What
// it says of the one who walks: 'whole', 'shadow' (out of their eyes: the head in the key's shadow alone) or 'none'
// (the camera at their face). No three.js: plain vectors.
//
//   OPEN_ROOMS (the kinds the long arm is for), MIN_DIST (by the ship's kind), NEAR_BODY (m)
//   createWalkCamera({ storage, onView }) → cam
//     mode() → 'first' | 'third'; toggle() → the new mode, kept and told (onView)
//     reset(): stood up anew: the kept mode at once, no shot, the arm at its full length
//     view({ layout, open, solids, kind, body, room, yaw, pitch, eye, climb, shot, dt }) → { pos, look, figure }
//       body: the walker's ({ x, y, z }); eye: the eyes' height over the feet; climb: { y } the eyes' height on a
//       ladder, or null; shot: { pos, look } over a thing, or null
//     state() → { eyeK, cineK, pinched } (the checks')
import { TIGHT, createTightMemo, eyePose, rayHit, stepBlend, tightPose } from '../../../lib/three/camera/tightArm';
import { lineClear } from '../../../lib/rooms/walker';
import { HIDE, isFirst, keepView, keptView, mixPose, otherView } from '../../../lib/viewMode';

export const OPEN_ROOMS = new Set(['hold']);
export const MIN_DIST = Object.freeze({ falcon: TIGHT.minDist, rv: 0.4 });
export const NEAR_BODY = 0.5;

export function createWalkCamera({ storage = null, onView = null } = {}) {
  let mode = keptView(storage);
  let eyeK = isFirst(mode) ? 1 : 0;
  let cineK = 0;
  let shotWas = null;
  let arm = createTightMemo();
  let pinched = false;
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };

  const castIn = (layout, open, solids) => {
    const clear = (p, q) => lineClear(layout, open, Object.assign(a, { x: p[0], y: p[1], z: p[2] }), Object.assign(b, { x: q[0], y: q[1], z: q[2] }), solids);
    return (from, dir, len) => rayHit(clear, from, dir, len, 8);
  };

  return {
    mode: () => mode,
    toggle() {
      mode = keepView(storage, otherView(mode));
      onView?.(mode);
      return mode;
    },
    reset() {
      mode = keptView(storage, mode);
      eyeK = isFirst(mode) ? 1 : 0;
      cineK = 0;
      shotWas = null;
      arm = createTightMemo();
      pinched = false;
    },
    view({ layout, open = () => true, solids = [], kind = 'falcon', body, room = null, yaw = 0, pitch = 0, eye = 1.62, climb = null, shot = null, dt = 0 }) {
      const here = layout.rooms.get(room) ?? layout.rooms.get(body.room);
      const floorY = here?.y ?? body.y;
      const ceilY = here ? here.y + here.h : body.y + 2.2;
      const feet = [body.x, body.y, body.z];
      const eyes = eyePose({ feet, yaw, pitch, eye, floorY, ceilY });
      if (climb) {
        eyes.look[1] += climb.y - eyes.pos[1];
        eyes.pos[1] = climb.y;
        return { ...eyes, figure: 'none' };
      }
      const third = tightPose({ feet, yaw, pitch, pivot: eye - 0.14 + TIGHT.up, dist: OPEN_ROOMS.has(here?.kind) ? TIGHT.open : TIGHT.tight, minDist: MIN_DIST[kind] ?? TIGHT.minDist, floorY, ceilY, cast: castIn(layout, open, solids), dt, memo: arm });
      // (squeezed under minDist: to the eyes until the arm is back out past the squeeze)
      pinched = pinched ? third.arm < TIGHT.squeeze : third.squeezed;
      eyeK = stepBlend(eyeK, isFirst(mode) || pinched, dt);
      const walked = mixPose(third, eyes, eyeK);
      if (shot) shotWas = shot;
      cineK = stepBlend(cineK, Boolean(shot), dt);
      const v = cineK > 0 && shotWas ? mixPose(walked, shotWas, cineK) : walked;
      if (cineK === 0) shotWas = null;
      let figure = 'whole';
      if (eyeK > HIDE && cineK < 0.5) figure = 'shadow';
      else if (Math.hypot(v.pos[0] - body.x, v.pos[2] - body.z) < NEAR_BODY && v.pos[1] < body.y + eye + 0.3) figure = 'none';
      return { pos: v.pos, look: v.look, figure };
    },
    state: () => ({ eyeK, cineK, pinched }),
  };
}
