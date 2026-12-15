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
// A station's own hangar (a mouth with `hangar`, hangarRun.js) is come up to slowing (glideAt), down to the speed
// its way in crosses the door at (`mouth.door[entry]`), and is always filmed from inside (the path's `deep`).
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
// A ship that sets down on a home bay's deck (bayEntry.js) runs on deep into the bay, past SHOT.inside.from in,
// and a bay is several units across where a ship is a third of one: filmed from its doorstep the ship was a speck,
// and filmed from over it, the floor. So inside, the shots are measured in the ship's own size (the path's `size`,
// its radius in map units), through a wider lens (LENS.bay, the view's `fov`), low on the deck:
//   in      as the ship crosses the mouth the picture cuts (the view's `cut`) to a camera standing on the deck
//           past where it will stop (trackView), to the side it came from, turning with it as it comes in at the
//           lens, lands, skids and stops in front of it
//   hit     a hard landing (fast or hot) has a shot before that one: a wide lens (LENS.hit) low on the deck where
//           the ship comes down, on the side it is not sliding to, the ship coming in over the mouth, hitting the
//           deck before it and going by (hitShot, hitView); then the cut to the deck's camera for the slide
//   shut    from there it draws back and looks up over the ship at the doors shutting behind it (sealShot, onto
//           doorsShot): the ship low in the picture, never under it, the doors' meeting line in it where the bay
//           is deep enough to have both. A hard landing's is cut to (the view's `cut`, 'doors'), after
//           SHOT.seal.hold of the seal held on the wreck: three seconds swum round a ship lying still was the
//           camera's show, not the ship's
//   up      as the bay's deck takes the ship up (dockStates.js's hoist) the shot goes up with it (hoistShot), and
//           comes back down with it before a launch
//   out     the same shot back from below (doorsShot), the ship turned nose out, the doors opening before it; and
//           as it goes, the camera goes out after it, behind and beside it, falling back a little as it gathers
//           speed (chaseOut), so the launch ends behind the ship, where the flight's own camera takes it up
// SHOT = { back, up, side, door, soft, deep, lead, out: { door, up, side }, seal: { back, up, hold }, vent,
//   inside: { from }, track: { ahead, side, up, fill, push }, hit: { ahead, side, up, lead, past, hold },
//   doors: { back, most, side, up, toward, low, high }, chase: { fall, most }, hoist: { ride, follow } }, map units,
//   but track, hit, doors and chase, in the ship's sizes (doors' low and high: where in the picture, as shares of
//   the lens's half angle, the ship may be at the lowest and the doors' middle at the highest; track's push: the
//   share the lens closes on a ship lying still; hit's lead, hold and seal's hold: seconds, and a share of the
//   seal; hoist's ride and follow: shares of the lift)
// LENS = { bay, long, wide, hit }: the lens inside a bay, the longest the deck's camera follows a far ship in with
//   (track's fill: the share of the picture's half height the ship's radius is kept at while it is far), the widest
//   the doors' shot opens to, to have a ship near the mouth and the doors high over it in one picture, and the hit's;
//   degrees (vertical)
//   (proofs/Proofs/BayLift.lean: `span_lens` and the two limits for the deck's camera, `ship_in` and `doors_in` for
//   the doors' shot, `ride_keeps` for the shot that goes up with the ship)
// RUN's lie: the seconds a hard landing lies where it stopped before the doors start, by its way in
// approachView(path, mouth, t) → { pos, look, up, fov?, cut? } t seconds along the run in (and on, slowing in the bay);
//   cut: the shot's name where it is not the doorstep's ('hit', 'deck'), for the dock to cut on
// trackView(path, mouth, t) → { pos, look, up, fov }: the deck's camera, for a path that settles deep
// hitShot(path, mouth, t) → whether the hit's camera has the picture; hitView(path, mouth, t) → its { pos, look, up, fov }
// hoistShot(view, lift) → the view gone up with a ship lifted `lift` (map units)
// inBay(ship, mouth) → how far in past the mouth a ship is (map units, along the face)
// doorsShot(ship, mouth, { size, side }) → { pos, look, up, fov }: a ship deep in the bay filmed from behind and
//   beside it, deeper in, looking out over it at the doors (no deeper than the back wall)
// chaseOut(from, ship, mouth, { size, side }) → { pos, look, up, fov }: doorsShot carried out after the ship, `from`
//   where it stood, `ship` where it is now
// launchShot(ship, mouth) → { pos, look, up }: ship, launchAt's
// sealShot(path, mouth, k), ventShot(ship, mouth, k) → { pos, look, up }, k: how far through (0 … 1)

import { SINK, gunPullAt, runAt, runIn } from '../gunPull';
import { SHIP, headingTo, noseOf } from '../ship';
import { ENTRY, SETTLE, entryOf, settleAt, settleOf } from './bayEntry';

export const RUN = Object.freeze({ speed: 5, min: 3, max: 8, hand: 1.2, field: 3, settle: 0.8, quick: 1, most: 16, rest: 0.35, lie: Object.freeze({ fast: 0.5, hot: 0.9 }) });
export const LAUNCH = Object.freeze({ accel: 2.5, speed: 3.3 });
export const SHOT = Object.freeze({
  back: 1.35,
  up: 0.38,
  side: 0.3,
  door: 2.4,
  soft: 1.2,
  deep: 2,
  lead: 0.5,
  out: Object.freeze({ door: 2.8, up: 0.5, side: 1.25 }),
  seal: Object.freeze({ back: 3.2, up: 0.5, hold: 0.12 }),
  vent: 1.4,
  inside: Object.freeze({ from: 1.2 }),
  track: Object.freeze({ ahead: 3.4, side: 2, up: 0.55, fill: 0.3, push: 0.12 }),
  hit: Object.freeze({ ahead: 3.5, side: 2.4, up: -0.2, lead: 0.3, past: 5, hold: 0.45 }),
  doors: Object.freeze({ back: 3.2, most: 5.5, side: 1.1, up: 0.45, toward: 0.3, low: 0.4, high: 0.8 }),
  chase: Object.freeze({ fall: 0.25, most: 6 }),
  hoist: Object.freeze({ ride: 0.72, follow: 0.5 }),
});
export const LENS = Object.freeze({ bay: 46, long: 11, wide: 56, hit: 64 });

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

// (the ship's size, for the shots inside a bay: the path's, a ship's own by default)
const sizeOf = (o) => (o?.size > 0 ? o.size : SHIP.radius);
// (the side a ship came from, across the mouth: the cameras keep to it, and never swing across its line)
export const sideOf = (path, mouth) => (dot(sub(path.from, mouth.at), acrossOf(mouth.face)) < 0 ? -1 : 1);
// (a path that sets the ship down deep in a bay: filmed from inside it)
// (and one into a station's own hangar, a room a few ships long: always from inside it)
const deepOf = (path) => Boolean(path?.settle && (path.deep || path.settle.D > SHOT.inside.from));
// (how far past a point `inBy` in a camera may stand: `want`, short of the bay's back wall)
const roomPast = (mouth, inBy, want) => Math.max(0, Math.min(want, (mouth.room ?? Infinity) + mouth.r * 0.3 - inBy));

export function dockPath(ship, mouth, { size = null } = {}) {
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
  if (mouth.hangar) {
    // a station's own hangar (hangarRun.js): a door a few ships across, so the ship comes up to it slowing, to
    // the speed its way in crosses a door at (mouth.door), not gathering speed into it; then stops on its deck
    const vDoor = Math.max(0.05, mouth.door?.[entry] ?? ENTRY.fast);
    const time = clamp((2 * distance) / Math.max(1e-6, speed + vDoor), RUN.quick, RUN.max);
    const per = distance / time;
    const glide = [Math.min(3, speed / per), Math.min(3, vDoor / per)];
    const run = { distance, time, run: time, far: distance, hand: 0, v0: glide[0] * per, slow: glide[1] * per, end: glide[1] * per, even: true, glide };
    const settle = settleOf(entry, run.end, mouth, side);
    let field = 0;
    if (distance > depth) {
      let lo = 0;
      let hi = time;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (distance * (1 - glideAt(glide, mid / time).s) <= depth) hi = mid;
        else lo = mid;
      }
      field = hi;
    }
    return { ship, from, c1, c2, to, normal, distance, time, initial: run.v0, run, entry, settle, size, deep: true, field, arrive: time + settle.T + (RUN.lie[entry] ?? RUN.rest) };
  }
  if (entry !== 'slow') {
    // fast or hot (bayEntry.js): it keeps its speed to the mouth, and stops in the bay as hard as it came
    const vIn = clamp(speed, ENTRY.fast, RUN.most);
    const time = clamp(distance / vIn, RUN.quick, RUN.max);
    const v = distance / time;
    const settle = settleOf(entry, v, mouth, side);
    const run = { distance, time, run: time, far: distance, hand: 0, v0: v, slow: v, end: v, even: true };
    return { ship, from, c1, c2, to, normal, distance, time, initial: v, run, entry, settle, size, field: distance <= depth ? 0 : (distance - depth) / v, arrive: time + settle.T + (RUN.lie[entry] ?? RUN.rest) };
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
  return { ship, from, c1, c2, to, normal, distance, time, initial, run, entry, settle, size, field, arrive: time + (settle ? settle.T + RUN.rest : RUN.settle) };
}

// a glide: the share of the way gone and the pace (shares a share of the time) u of the time through, leaving at
// m0 of the mean pace and arriving at m1 of it (a cubic through 0 and 1 with those slopes: it only goes on while
// neither is over 3)
export function glideAt([m0, m1], u) {
  const x = clamp(u, 0, 1);
  const a = m0 + m1 - 2;
  const b = 3 - 2 * m0 - m1;
  return { s: ((a * x + b) * x + m0) * x, v: (3 * a * x + 2 * b) * x + m0 };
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
    if (path.run.glide) {
      const g = glideAt(path.run.glide, t / time);
      const { point, dir } = curveAt(path, g.s);
      return flying(ship, point, dir, (g.v * distance) / time, { bank: (ship.bank || 0) * (1 - t / time) });
    }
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

// the deck's camera: standing past where the ship will stop, on the side it came from, low, turning with it
export function trackView(path, mouth, t) {
  const z = sizeOf(path);
  const f = mouth.face;
  const end = dockShipAt(path, path.time + path.settle.T);
  const e = [end.x, end.y, end.z];
  const deeper = roomPast(mouth, inBay(end, mouth), SHOT.track.ahead * z);
  const pos = along(along(along(e, f, -deeper), acrossOf(f), sideOf(path, mouth) * SHOT.track.side * z), UP, SHOT.track.up * z);
  const ship = dockShipAt(path, t);
  // (a bay is some forty of the ship's sizes deep: through the bay's own lens the ship was a speck from the mouth
  // to the last of its skid. So the lens is long while it is far, the ship SHOT.track.fill of the picture's height,
  // and opens to the bay's as it comes: a long lens following it in, the whole landing at a size to be seen)
  const far = len(sub([ship.x, ship.y, ship.z], pos));
  // (and once it lies still the lens closes a little on it: the picture goes on moving while the ship does not)
  const lain = smooth((t - path.time - path.settle.T) / Math.max(1e-6, path.arrive - path.time - path.settle.T));
  const fov = clamp((Math.atan2(z, SHOT.track.fill * far) * 360) / Math.PI, LENS.long, LENS.bay) * (1 - SHOT.track.push * lain);
  // (turning with the ship, but not nodding with every bounce once it is near: most of its height, the rest where
  // it will lie; far off, through the long lens, on the ship itself, or it would be out of so narrow a picture)
  const still = clamp((0.3 * (fov - LENS.long)) / (LENS.bay - LENS.long), 0, 0.3);
  return { pos, look: [ship.x, ship.y * (1 - still) + end.y * still + 0.2 * z * (still / 0.3), ship.z], up: [...UP], fov };
}

// a hard landing's first shot inside: a camera low on the deck a little past where the ship comes down, on the
// side it is not sliding to, through a wide lens, turning with the ship as it comes in over the mouth, hits the
// deck before it and goes by. `hitShot` says while that is the picture: from SHOT.hit.lead seconds before the
// mouth (the whole run in, where it is that short) until the ship is SHOT.hit.past of its sizes on past the
// camera, and no later than its last SHOT.hit.hold of a second sliding, which is the deck camera's to show
const hard = (path) => Boolean(path?.settle && path.entry !== 'slow' && deepOf(path));
function hitAt(path, mouth) {
  const z = sizeOf(path);
  const end = dockShipAt(path, path.time + path.settle.T);
  const down = settleAt(path.settle, SETTLE[path.settle.kind].land * path.settle.T).s;
  const inBy = Math.min(down + SHOT.hit.ahead * z, path.settle.D * 0.7);
  const pos = along(along(along([mouth.at[0], end.y + SHOT.hit.up * z, mouth.at[2]], mouth.face, -inBy), acrossOf(mouth.face), -sideOf(path, mouth) * SHOT.hit.side * z), UP, 0);
  return { pos, inBy };
}
export function hitShot(path, mouth, t) {
  if (!hard(path) || t < path.time - SHOT.hit.lead || t >= path.time + path.settle.T - SHOT.hit.hold) return false;
  return inBay(dockShipAt(path, t), mouth) < hitAt(path, mouth).inBy + SHOT.hit.past * sizeOf(path);
}
export function hitView(path, mouth, t) {
  const { pos } = hitAt(path, mouth);
  const ship = dockShipAt(path, t);
  return { pos, look: [ship.x, ship.y, ship.z], up: [...UP], fov: LENS.hit };
}

export function approachView(path, mouth, t, inside = true) {
  // (a hard landing: the hit, from the deck, then the slide from past where it stops)
  if (inside && hitShot(path, mouth, t)) return { ...hitView(path, mouth, t), cut: 'hit' };
  // (a ship that runs on deep into a bay, onto its deck: once through the mouth, the picture cuts to the deck's camera)
  if (inside && deepOf(path) && t >= path.time) return { ...trackView(path, mouth, t), cut: 'deck' };
  const ship = dockShipAt(path, t);
  const p = [ship.x, ship.y, ship.z];
  const f = mouth.face;
  const across = acrossOf(f);
  // (on the side the ship came from, so the camera never swings across its line)
  const side = sideOf(path, mouth);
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

// (how far in past the mouth a ship stopped: past SHOT.inside.from, it is filmed from inside the bay)
export const inBay = (ship, mouth) => -dot(sub([ship.x, ship.y, ship.z], mouth.at), mouth.face);

// a ship deep in the bay and the doors behind it, in one picture: from deeper in than the ship, low and to one
// side, looking out over it. The doors' middle is the mouth's, well over a ship on the deck: the camera stands
// back far enough to have both where the bay has the room (never nearer than SHOT.doors.back), and looks up as
// far as keeps the ship in the picture's foot (SHOT.doors.low) and no further than puts the doors' middle at its
// head (high)
export function doorsShot(ship, mouth, { size = null, side = 1 } = {}) {
  const z = sizeOf({ size });
  const f = mouth.face;
  const p = [ship.x, ship.y, ship.z];
  const inBy = inBay(ship, mouth);
  const half = (LENS.bay * Math.PI) / 360;
  const up = SHOT.doors.up * z;
  const tall = Math.max(0, mouth.at[1] - (p[1] + up)); // (the doors' middle over the camera)
  // (back enough that the doors' middle is no higher than the ship is low, in the lens: both in the picture)
  const need = tall / Math.tan((SHOT.doors.low + SHOT.doors.high) * half) - inBy;
  const back = Math.max(2 * z, roomPast(mouth, inBy, clamp(need, SHOT.doors.back * z, SHOT.doors.most * z)));
  const pos = along(along(along(p, f, -back), acrossOf(f), side * SHOT.doors.side * z), UP, up);
  // (a ship that stopped near the mouth has the doors high over it: the lens opens, to LENS.wide, as far as has
  // the ship in the picture's foot and the doors' middle in its head at once)
  const level = Math.atan2(-up, back);
  const over = Math.atan2(tall, back + inBy);
  const lens = clamp((over - level) / (SHOT.doors.low + SHOT.doors.high), half, (LENS.wide * Math.PI) / 360);
  const lowest = level + SHOT.doors.low * lens; // (as far up as it may look, the ship still in it)
  const doors = over - (1 - SHOT.doors.high) * lens; // (and as far as it need)
  const tilt = Math.max(0, Math.min(lowest, doors));
  // (looking straight down the bay past the ship, at the doors before it: not across at the mouth's middle, which
  // put a ship that had slid to one side at the picture's edge)
  const aim = along(p, f, Math.max(0, inBy) * SHOT.doors.toward);
  const reach = Math.hypot(aim[0] - pos[0], aim[2] - pos[2]);
  return { pos, look: [aim[0], pos[1] + reach * Math.tan(tilt), aim[2]], up: [...UP], fov: (lens * 360) / Math.PI };
}

// the launch from deep in the bay: doorsShot gone out after the ship, as far behind it as it stood and a little
// more as the ship gathers speed, at its side and its height, looking where it looked
export function chaseOut(from, ship, mouth, { size = null, side = 1 } = {}) {
  const z = sizeOf({ size });
  const f = mouth.face;
  const base = doorsShot(from, mouth, { size, side });
  const a = [from.x, from.y, from.z];
  const p = [ship.x, ship.y, ship.z];
  const gone = sub(p, a);
  const fall = Math.min(SHOT.chase.most * z, SHOT.chase.fall * Math.max(0, dot(gone, f)));
  const carry = along(gone, f, -fall);
  return { pos: base.pos.map((v, i) => v + carry[i]), look: base.look.map((v, i) => v + carry[i]), up: [...UP], fov: base.fov };
}

export function sealShot(path, mouth, k) {
  // (from where the run in left it, the deck's camera or the doorstep's)
  const v = approachView(path, mouth, path.arrive);
  if (deepOf(path)) {
    // (the ship deep in: the camera draws back past it and looks up over it at the doors shutting behind it)
    const to = doorsShot(dockShipAt(path, path.arrive), mouth, { size: path.size, side: sideOf(path, mouth) });
    // (a hard landing is cut, not swum: the deck's camera holds on the wreck as the doors start, then the
    // picture is behind it, on them)
    if (hard(path)) return k < SHOT.seal.hold ? v : { ...to, cut: 'doors' };
    const e = smooth(k * 1.5);
    return { pos: v.pos.map((x, i) => x + (to.pos[i] - x) * e), look: v.look.map((x, i) => x + (to.look[i] - x) * e), up: [...UP], fov: v.fov + (to.fov - v.fov) * e };
  }
  const door = approachView(path, mouth, path.arrive, false);
  const to = along(along(door.pos, mouth.face, SHOT.seal.back), UP, SHOT.seal.up);
  const e = smooth(k);
  return { pos: v.pos.map((x, i) => x + (to[i] - x) * e), look: v.look.map((x, i) => x + (door.look[i] - x) * e), up: [...UP] };
}

// a shot of a ship on the bay's floor, gone up with it as its deck takes it up `lift` (map units): the camera
// rides up SHOT.hoist.ride of the way, so the ship stays the picture and the floor falls away under it (a camera
// left on the floor looked up at the plate's underside, and the plate hid the ship), and looks up after it by
// SHOT.hoist.follow of the rest, so the ship climbs the picture a little as it goes
export function hoistShot(view, lift) {
  if (!view || !(lift > 0)) return view;
  const rode = SHOT.hoist.ride * lift;
  const more = SHOT.hoist.follow * (lift - rode);
  return { ...view, pos: [view.pos[0], view.pos[1] + rode, view.pos[2]], look: [view.look[0], view.look[1] + rode + more, view.look[2]] };
}

export function ventShot(ship, mouth, k) {
  const v = launchShot(ship, mouth);
  return { pos: along(v.pos, mouth.face, SHOT.vent * (1 - smooth(k))), look: v.look, up: [...UP] };
}
