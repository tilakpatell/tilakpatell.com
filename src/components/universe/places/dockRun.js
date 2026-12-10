// The ship's way into a station's mouth and back out of it, as plain
// numbers: tested in Node, flown by the dock (dockScene.js). Pure (no React,
// DOM or three.js).
//
// In: the portal's pull, slowed (gunPull.js): a curve leaving along the nose
// and coming in square on the mouth, run at the ship's own speed to the
// doorstep and gathering speed into the mouth over its last RUN.hand
// seconds, then on past it, slowing to a stop in the bay (gunPull.js's sink,
// SINK units in). How long by how far: distance / RUN.speed, inside
// RUN.min … RUN.max. The mouth's field is the stretch within RUN.field
// mouths' radii of it: until the ship is in it the stick takes it back.
//
// Out: from where it stopped inside, straight out along the mouth's face,
// from still, gaining LAUNCH.accel a second up to LAUNCH.speed, nose out;
// clear once past the field.
//
// RUN = { speed, min, max, hand, field, settle }; LAUNCH = { accel, speed }
// dockPath(ship, mouth) → a path: gunPull.js's { from, c1, c2, to, normal,
//   distance, time, initial, run, ship }, normal −face (into the mouth), and
//   field: the seconds along it it enters the field (0 when it starts there),
//   arrive: the seconds it stops in the bay (time + RUN.settle).
//   ship: { x, y, z, heading, pitch, bank, speed }; mouth: stationKit.js's
//   mouthOf { at, face, r }
// dockShipAt(path, t) → the ship t seconds along it (gunPull.js's gunPullAt)
// inField(path, t) → whether it is in the field t seconds along
// launchAt(ship, mouth, t) → the ship t seconds out: at the mouth less SINK
//   along the face, then out along it; heading and pitch along the face,
//   level, its speed; turn rates and slip zeroed, as a pull's are
// launchClear(mouth, t) → whether it is past the field t seconds out
// fieldOf(mouth) → the field's depth, in map units: RUN.field × r

import { SINK, gunPullAt, runAt, runIn } from '../gunPull';
import { headingTo, noseOf } from '../ship';

export const RUN = Object.freeze({ speed: 5, min: 3, max: 8, hand: 1.2, field: 3, settle: 0.8 });
export const LAUNCH = Object.freeze({ accel: 2.5, speed: 3.3 });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export const fieldOf = (mouth) => RUN.field * (mouth?.r ?? 0);

export function dockPath(ship, mouth) {
  const from = [ship.x, ship.y, ship.z];
  const to = [...mouth.at];
  const normal = mouth.face.map((v) => -v);
  const distance = len(sub(to, from));
  const speed = Math.max(0, ship.speed || 0);
  const time = clamp(distance / RUN.speed, RUN.min, RUN.max);
  const initial = Math.min(speed, distance / time);
  const nose = noseOf(ship);
  const k = distance / 3;
  const c1 = from.map((v, i) => v + nose[i] * k);
  const c2 = to.map((v, i) => v - normal[i] * k);
  const run = runIn(distance, time, initial, RUN.hand);
  // (when the run is within the field of the mouth: found along the run, which only goes on)
  const depth = fieldOf(mouth);
  let field = time;
  if (distance <= depth) field = 0;
  else {
    let lo = 0;
    let hi = time;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (distance - runAt(run, mid).s <= depth) hi = mid;
      else lo = mid;
    }
    field = hi;
  }
  return { ship, from, c1, c2, to, normal, distance, time, initial, run, field, arrive: time + RUN.settle };
}

export const dockShipAt = (path, t) => gunPullAt(path, t);
export const inField = (path, t) => t >= path.field;

// how far out and how fast, t seconds after the launch starts
function outAt(t) {
  const tv = LAUNCH.speed / LAUNCH.accel;
  if (t <= 0) return { s: 0, v: 0 };
  if (t < tv) return { s: 0.5 * LAUNCH.accel * t * t, v: LAUNCH.accel * t };
  return { s: 0.5 * LAUNCH.accel * tv * tv + LAUNCH.speed * (t - tv), v: LAUNCH.speed };
}

export function launchAt(ship, mouth, t) {
  const { s, v } = outAt(t);
  const f = mouth.face;
  const d = s - SINK;
  return {
    ...ship,
    x: mouth.at[0] + f[0] * d,
    y: mouth.at[1] + f[1] * d,
    z: mouth.at[2] + f[2] * d,
    heading: Math.hypot(f[0], f[2]) > 1e-4 ? headingTo(f[0], f[2]) : (ship.heading ?? 0),
    pitch: Math.asin(clamp(f[1], -1, 1)),
    bank: 0,
    speed: v,
    vy: f[1] * v,
    slip: [0, 0, 0],
    lift: 0,
    rate: 0,
    tipRate: 0,
    rollRate: 0,
  };
}

export const launchClear = (mouth, t) => outAt(t).s - SINK >= fieldOf(mouth);
