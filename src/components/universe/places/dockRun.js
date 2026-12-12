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
// A ship that comes in fast or hot, or sets down on a home bay's deck, runs on deep into the bay
// (bayEntry.js): past SHOT.inside.from in, the camera follows it through the mouth, behind and over it
// (SHOT.inside), eased off the doorstep over `ease` seconds.
// SHOT = { back, up, side, door, soft, deep, lead, out: { door, up, side }, seal: { back, up }, vent, inside: { from, ease,
//   back, up, side } }, map units
// approachView(path, mouth, t) → { pos, look, up } t seconds along the run in (and on, slowing in the bay)
// inBay(ship, mouth) → how far in past the mouth a ship is (map units, along the face)
// bayShot(ship, mouth) → { pos, look, up }: a ship deep in the bay (past SHOT.inside.from) filmed out from inside it,
//   behind and over it (SHOT.bay), looking out through the doors: the vent's and the launch's shot for it
// launchShot(ship, mouth) → { pos, look, up }: ship, launchAt's
// sealShot(path, mouth, k), ventShot(ship, mouth, k) → { pos, look, up }, k: how far through (0 … 1). A ship
// that ran on deep into the bay (SHOT.inside.from) is filmed shut in from inside it: the camera comes round past
// it, up and to the other side (SHOT.seal's past, high, wide), and looks back over it at the doors shutting.

import { SINK, gunPullAt, runAt, runIn } from '../gunPull';
import { headingTo, noseOf } from '../ship';
import { ENTRY, entryOf, settleAt, settleOf } from './bayEntry';

export const RUN = Object.freeze({ speed: 5, min: 3, max: 8, hand: 1.2, field: 3, settle: 0.8, quick: 1, most: 16, rest: 0.35 });
export const LAUNCH = Object.freeze({ accel: 2.5, speed: 3.3 });
export const SHOT = Object.freeze({ back: 1.35, up: 0.38, side: 0.3, door: 2.4, soft: 1.2, deep: 2, lead: 0.5, out: Object.freeze({ door: 2.8, up: 0.5, side: 1.25 }), seal: Object.freeze({ back: 3.2, up: 0.5, past: 1.4, high: 0.6, wide: 1.3 }), vent: 1.4, bay: Object.freeze({ back: 1.6, up: 0.9, side: 0.7, ahead: 3 }), inside: Object.freeze({ from: 1.2, ease: 0.7, back: 2.1, up: 0.75, side: 0.55 }) });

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
  const entry = entryOf(speed);
  const nose = noseOf(ship);
  const k = distance / 3;
  const c1 = from.map((v, i) => v + nose[i] * k);
  const c2 = to.map((v, i) => v - normal[i] * k);
  const depth = fieldOf(mouth);
  // (the side it came from: the way a hard landing slews)
  const side = dot(sub(from, mouth.at), acrossOf(mouth.face)) < 0 ? -1 : 1;
  const deck = (mouth.deck ?? 0) > 0;
  if (entry !== 'slow') {
    // fast or hot (bayEntry.js): it keeps its speed to the mouth, and stops in the bay as hard as it came
    const vIn = clamp(speed, ENTRY.fast, RUN.most);
    const time = clamp(distance / vIn, RUN.quick, RUN.max);
    const v = distance / time;
    const settle = settleOf(entry, v, mouth, side);
    const run = { distance, time, run: time, far: distance, hand: 0, v0: v, slow: v, end: v, even: true };
    return { ship, from, c1, c2, to, normal, distance, time, initial: v, run, entry, settle, field: distance <= depth ? 0 : (distance - depth) / v, arrive: time + settle.T + RUN.rest };
  }
  const time = clamp(distance / RUN.speed, RUN.min, RUN.max);
  const initial = Math.min(speed, distance / time);
  const run = runIn(distance, time, initial, RUN.hand);
  // (when the run is within the field of the mouth: found along the run, which only goes on)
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
  // (a bay with a deck, a home station's: set down on it; a trader's: into its goo as before)
  const settle = deck ? settleOf('slow', run.end, mouth, side) : null;
  return { ship, from, c1, c2, to, normal, distance, time, initial, run, entry, settle, field, arrive: time + (settle ? settle.T + RUN.rest : RUN.settle) };
}

// (the curve's point and direction at u: the run in kept at an even speed, fast and hot)
function curveAt(p, u) {
  const w = 1 - u;
  const point = [0, 1, 2].map((i) => w * w * w * p.from[i] + 3 * w * w * u * p.c1[i] + 3 * w * u * u * p.c2[i] + u * u * u * p.to[i]);
  const dir = [0, 1, 2].map((i) => 3 * w * w * (p.c1[i] - p.from[i]) + 6 * w * u * (p.c2[i] - p.c1[i]) + 3 * u * u * (p.to[i] - p.c2[i]));
  const l = len(dir);
  return { point, dir: l > 1e-9 ? dir.map((x) => x / l) : p.normal };
}

const flying = (ship, point, dir, speed, more = {}) => ({
  ...ship,
  x: point[0],
  y: point[1],
  z: point[2],
  heading: Math.hypot(dir[0], dir[2]) > 1e-4 ? headingTo(dir[0], dir[2]) : ship.heading,
  pitch: Math.asin(clamp(dir[1], -1, 1)),
  bank: 0,
  speed,
  vy: dir[1] * speed,
  slip: [0, 0, 0],
  lift: 0,
  rate: 0,
  tipRate: 0,
  rollRate: 0,
  touch: null,
  ...more,
});

// the ship t seconds along: to the mouth by the run (gunPull.js's for a slow one), then past it settling in the bay
// (bayEntry.js's settleAt): braked, set down on the deck, a hard one's slew and skid, `touch` while it skids
// ('bay': the scene's scrape), and `shake`, the camera's
export function dockShipAt(path, t) {
  if (!path.settle) return gunPullAt(path, t);
  const { ship, distance, time, normal, to } = path;
  if (t < time && distance > 1e-6) {
    if (!path.run.even) return { ...gunPullAt(path, t), touch: null };
    const { point, dir } = curveAt(path, clamp(t / time, 0, 1));
    return flying(ship, point, dir, path.run.end, { bank: (ship.bank || 0) * (1 - t / time) });
  }
  const st = settleAt(path.settle, t - time);
  const across = acrossOf(normal);
  const point = [0, 1, 2].map((i) => to[i] + normal[i] * st.s + across[i] * st.across - (i === 1 ? st.drop : 0));
  const base = flying(ship, point, normal, st.v);
  return { ...base, heading: base.heading + st.yaw, pitch: base.pitch + st.pitch, bank: st.bank, touch: st.touch ? 'bay' : null, shake: st.shake };
}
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

export function approachView(path, mouth, t, inside = true) {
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
  // (a ship that runs on deep into a bay, onto its deck: once through the mouth, the camera follows it in, behind and
  // over it, eased off the doorstep, and looks at it rather than past it)
  const deep = inside && path.settle && path.settle.D > SHOT.inside.from ? clamp((t - path.time) / SHOT.inside.ease, 0, 1) : 0;
  if (deep > 0) {
    const e = deep * deep * (3 - 2 * deep);
    const behind = along(along(along(p, f, SHOT.inside.back), UP, SHOT.inside.up), across, side * SHOT.inside.side);
    return { pos: pos.map((v, i) => v + (behind[i] - v) * e), look: look.map((v, i) => v + (p[i] - v) * e), up: [...UP] };
  }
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
  // (from where the run in left it, inside behind the ship or on the doorstep, drawn back out off the doorway)
  const v = approachView(path, mouth, path.arrive);
  const deep = path.settle && path.settle.D > SHOT.inside.from;
  let to;
  let look;
  if (deep) {
    // (the ship deep in: the camera comes round in the bay, past it and up to one side, and looks back over it at the
    // doors shutting behind it; no deeper than the bay's back wall)
    const ship = dockShipAt(path, path.arrive);
    const p = [ship.x, ship.y, ship.z];
    const f = mouth.face;
    const across = acrossOf(f);
    const side = dot(sub(path.from, mouth.at), across) < 0 ? -1 : 1;
    const inBy = -dot(sub(p, mouth.at), f);
    const deeper = Math.max(0, Math.min(SHOT.seal.past, (mouth.room ?? Infinity) + mouth.r * 0.3 - inBy));
    to = along(along(along(p, f, -deeper), UP, SHOT.seal.high), across, -side * SHOT.seal.wide);
    look = along(p, f, Math.max(0.4, inBy * 0.35));
  } else {
    const door = approachView(path, mouth, path.arrive, false);
    to = along(along(door.pos, mouth.face, SHOT.seal.back), UP, SHOT.seal.up);
    look = door.look;
  }
  const e = smooth(deep ? k * 1.5 : k);
  return { pos: v.pos.map((x, i) => x + (to[i] - x) * e), look: v.look.map((x, i) => x + (look[i] - x) * e), up: [...UP] };
}

// (how far in past the mouth a ship stopped: past SHOT.inside.from, it is filmed out from inside the bay)
export const inBay = (ship, mouth) => -dot(sub([ship.x, ship.y, ship.z], mouth.at), mouth.face);

// the way out from deep in the bay: behind the ship and over it, to one side, looking out past it through the doors
// (no deeper than the back wall): held still while the doors open and the ship goes out through them
export function bayShot(ship, mouth) {
  const f = mouth.face;
  const across = acrossOf(f);
  const p = [ship.x, ship.y, ship.z];
  const inBy = inBay(ship, mouth);
  const behind = Math.max(0.3, Math.min(SHOT.bay.back, (mouth.room ?? Infinity) + mouth.r * 0.3 - inBy));
  const pos = along(along(along(p, f, -behind), UP, SHOT.bay.up), across, SHOT.bay.side);
  return { pos, look: along([mouth.at[0], p[1] * 0.5 + mouth.at[1] * 0.5, mouth.at[2]], f, SHOT.bay.ahead), up: [...UP] };
}

export function ventShot(ship, mouth, k) {
  const v = launchShot(ship, mouth);
  return { pos: along(v.pos, mouth.face, SHOT.vent * (1 - smooth(k))), look: v.look, up: [...UP] };
}
