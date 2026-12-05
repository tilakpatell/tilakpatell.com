// Rick's portal taking the ship in, as plain numbers: tested in Node, flown
// by scene.js. An open portal the ship is heading at (gunCatch) takes it: the
// stick's let go and the ship is drawn along a curve that ends square on the
// mouth (gunPull), gathering speed, so it goes in through the middle however
// it came at it. Its arrival is known in advance, so the page's portal jump
// starts as the goo fills the view (gunPortal.js's CROSS: `hand` seconds
// before the mouth), not after the ship is already through. Past the mouth it
// sinks into the goo (SINK) and stops there, the camera still on this side,
// so nothing of the far side of the plane shows before the jump's flash.
//
// gunCatch(ship, spot, age) → whether the open portal takes the ship now
// gunPull(ship, spot) → a path: { from, c1, c2, to, normal, distance, time, initial, ship }
// gunPullAt(path, t) → the ship t seconds along it (on into the goo past `time`)
// pullHand(path) → the seconds along it the page's jump starts at
// sinkAt(over, speed) → how far past a mouth a ship going in at `speed` is `over` seconds on

import { T } from '../hyperspace3d/timeline';
import { CROSS, GUN, gunOpen } from './gunPortal';
import { headingTo, noseOf } from './ship';

export const PULL = {
  reach: 1.3, // how far out it takes a ship, in ships' flying time to where the gun would open one (so the shot's own portal does)
  least: 8, // and at the least, in map units
  cone: 0.62, // the nose within about 52° of the mouth
  funnel: 0.5, // how far off the line it still takes a ship, per unit out, past the rim's catch
  open: 0.6, // how open it has to be
  min: 0.6, // the pull's seconds, at the least
  max: 1.05, // and at the most
};

// How far past the mouth a ship sinks into the goo: past its own length
// (0.26), short of the chase camera (flight.js's CHASE.dist, 1.1)
export const SINK = 0.55;

// the page's jump starts this many seconds before the mouth (its goo
// filling the view at CROSS.from, its flash at T.jump)
export const HAND = (T.jump - CROSS.from) / 1000;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const at = (s) => [s.x, s.y, s.z];

export function gunCatch(ship, spot, age) {
  if (!ship || !spot || gunOpen(age) < PULL.open || age > GUN.life - GUN.close) return false;
  const to = sub(spot.at, at(ship));
  // in front of it (the side it was fired from: the normal points through it)
  const along = dot(to, spot.normal);
  const speed = Math.abs(ship.speed || 0);
  const reach = Math.max(PULL.least, speed * GUN.lead * PULL.reach);
  if (along <= 0 || along > reach) return false;
  // in its funnel: near the line through its middle
  const off = len(sub(to, spot.normal.map((n) => n * along)));
  if (off > GUN.r * GUN.catch + along * PULL.funnel) return false;
  // and heading for it, not going by or away
  const d = len(to);
  return d < GUN.r || dot(noseOf(ship), to) / d >= PULL.cone;
}

// how far past a mouth a ship going in at `speed` is `over` seconds on: it
// slows into the goo and stops at SINK
export const sinkAt = (over, speed) => (over <= 0 ? 0 : SINK * (1 - Math.exp((-over * Math.max(speed, 1)) / SINK)));

export function gunPull(ship, spot) {
  const from = at(ship);
  const to = [...spot.at];
  const distance = len(sub(to, from));
  const speed = Math.max(0, ship.speed || 0);
  // as long as it would take at the speed it's going, inside the bounds
  const time = clamp(speed > 0.1 ? (distance / speed) * 0.85 : PULL.max, PULL.min, PULL.max);
  // the speed it's going carries in (but not past the mouth early)
  const initial = Math.min(speed, distance / time);
  // a curve leaving along the nose and coming in square on the mouth
  const nose = noseOf(ship);
  const k = distance / 3;
  const c1 = from.map((v, i) => v + nose[i] * k);
  const c2 = to.map((v, i) => v - spot.normal[i] * k);
  return { ship, from, c1, c2, to, normal: [...spot.normal], distance, time, initial };
}

export const pullHand = (path) => Math.max(0, path.time - HAND);

// the cubic's point and direction at u
function curve(p, u) {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const d = u * u * u;
  const point = [0, 1, 2].map((i) => a * p.from[i] + b * p.c1[i] + c * p.c2[i] + d * p.to[i]);
  const dir = [0, 1, 2].map((i) => 3 * v * v * (p.c1[i] - p.from[i]) + 6 * v * u * (p.c2[i] - p.c1[i]) + 3 * u * u * (p.to[i] - p.c2[i]));
  const l = len(dir);
  return { point, dir: l > 1e-9 ? dir.map((x) => x / l) : p.normal };
}

export function gunPullAt(path, t) {
  const { ship, distance, time, initial, normal, to } = path;
  const k = clamp(t / time, 0, 1);
  // gathering speed: the speed it had, then the rest of the way faster and faster
  const coast = initial * time;
  const s = k * (coast + (distance - coast) * k);
  const end = initial + (2 * (distance - coast)) / time; // (the speed at the mouth)
  let point;
  let dir;
  let speed;
  if (t < time && distance > 1e-6) {
    ({ point, dir } = curve(path, s / distance));
    speed = initial + (2 * (distance - coast) * k) / time;
  } else {
    // through the mouth, slowing into the goo
    const over = t - time;
    const sunk = sinkAt(over, end);
    point = to.map((v, i) => v + normal[i] * sunk);
    dir = normal;
    speed = end * Math.exp((-Math.max(0, over) * Math.max(end, 1)) / SINK);
  }
  return {
    ...ship,
    x: point[0],
    y: point[1],
    z: point[2],
    heading: Math.hypot(dir[0], dir[2]) > 1e-4 ? headingTo(dir[0], dir[2]) : ship.heading,
    pitch: Math.asin(clamp(dir[1], -1, 1)),
    bank: (ship.bank || 0) * (1 - k),
    speed,
    vy: 0,
    lift: 0,
    rate: 0,
    tipRate: 0,
    rollRate: 0,
  };
}
