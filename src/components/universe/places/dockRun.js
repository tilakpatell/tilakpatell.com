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
//
// The way in and out, filmed (a home station's bay: its mouth is several of
// the map's units across, the ship under one, so the flight's own camera
// either loses the bay or the ship). In, approachView: close behind the
// ship on the line from a point inside the bay out through it, a little
// above and to the side it came from, the mouth ahead and the ship low in
// the picture; never nearer the mouth than SHOT.door (eased onto it, a soft
// limit), so as the ship gathers speed into the bay the camera stops on the
// doorstep and watches it go in. Out, launchShot: from the doorstep, off to
// one side, the ship coming out of the bay past it and on. Between, a home
// bay's doors (dockStates.js's seal and vent): sealShot, the run in's last
// shot drawn slowly back off the doorway as the doors shut on the ship; and
// ventShot, from a little further out than the launch's, eased in onto it as
// the doors open, so the launch goes on from where it stops.
// SHOT = { back, up, side, door, soft, deep, lead, out: { door, up, side }, seal: { back, up }, vent }, map units
// approachView(path, mouth, t) → { pos, look, up } t seconds along the run in (and on, slowing in the bay)
// launchShot(ship, mouth) → { pos, look, up }: ship, launchAt's
// sealShot(path, mouth, k), ventShot(ship, mouth, k) → { pos, look, up }, k: how far through (0 … 1)

import { SINK, gunPullAt, runAt, runIn } from '../gunPull';
import { headingTo, noseOf } from '../ship';

export const RUN = Object.freeze({ speed: 5, min: 3, max: 8, hand: 1.2, field: 3, settle: 0.8 });
export const LAUNCH = Object.freeze({ accel: 2.5, speed: 3.3 });
export const SHOT = Object.freeze({ back: 1.35, up: 0.38, side: 0.3, door: 2.4, soft: 1.2, deep: 2, lead: 0.5, out: Object.freeze({ door: 2.8, up: 0.5, side: 1.25 }), seal: Object.freeze({ back: 1.6, up: 0.3 }), vent: 1.4 });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
const UP = [0, 1, 0];
// (across the mouth, level: for a mouth facing up or down, along x)
const acrossOf = (f) => {
  if (Math.abs(f[1]) > 0.9) return [1, 0, 0];
  const l = Math.hypot(f[0], f[2]) || 1;
  return [-f[2] / l, 0, f[0] / l];
};
// (the larger of two, the corner rounded over `k`: the camera eased onto the doorstep, not stopped on it)
const softMax = (a, b, k) => (a + b + Math.sqrt((a - b) * (a - b) + k * k)) / 2;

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

export function approachView(path, mouth, t) {
  const ship = dockShipAt(path, t);
  const p = [ship.x, ship.y, ship.z];
  const f = mouth.face;
  const across = acrossOf(f);
  // (on the side the ship came from, so the camera never swings across its line)
  const side = dot(sub(path.from, mouth.at), across) < 0 ? -1 : 1;
  const aim = along(mouth.at, f, -SHOT.deep);
  const to = sub(aim, p);
  const l = len(to);
  const dir = l > 1e-6 ? to.map((v) => v / l) : f.map((v) => -v);
  let pos = along(along(along(p, dir, -SHOT.back), UP, SHOT.up), across, side * SHOT.side);
  const out = dot(sub(pos, mouth.at), f);
  pos = along(pos, f, softMax(out, SHOT.door, SHOT.soft) - out);
  const look = p.map((v, i) => v + (aim[i] - v) * SHOT.lead);
  return { pos, look, up: [...UP] };
}

export function launchShot(ship, mouth) {
  const f = mouth.face;
  const across = acrossOf(f);
  const pos = along(along(along(mouth.at, f, SHOT.out.door), UP, SHOT.out.up), across, SHOT.out.side);
  return { pos, look: [ship.x + f[0] * 0.4, ship.y + f[1] * 0.4, ship.z + f[2] * 0.4], up: [...UP] };
}

const smooth = (k) => {
  const x = Math.min(1, Math.max(0, k || 0));
  return x * x * (3 - 2 * x);
};

export function sealShot(path, mouth, k) {
  const v = approachView(path, mouth, path.arrive);
  const e = smooth(k);
  return { pos: along(along(v.pos, mouth.face, SHOT.seal.back * e), UP, SHOT.seal.up * e), look: v.look, up: [...UP] };
}

export function ventShot(ship, mouth, k) {
  const v = launchShot(ship, mouth);
  return { pos: along(v.pos, mouth.face, SHOT.vent * (1 - smooth(k))), look: v.look, up: [...UP] };
}
