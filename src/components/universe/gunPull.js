// Rick's portal taking the ship in, as plain numbers: tested in Node, flown
// by scene.js. An open portal the ship is heading at (gunCatch) takes it: the
// stick's let go and the ship is drawn along a curve that ends square on the
// mouth (gunPull), gathering speed, so it goes in through the middle however
// it came at it. The door fits the ship (gunPortal.js's doorRadius), so the
// ship goes in first and on through at the speed it went in, the chase camera
// after it, and the page's portal jump starts as the camera crosses the sheet
// (pullHand: CAMERA past the mouth), the goo all round it. However far off the
// mouth is (a portal opened ahead of a ship on the pulse drive is hundreds of
// units out), the run in (runIn) slows it to the DOORSTEP and gathers speed
// over the last HAND seconds into the mouth. (Till 17 December the door was
// some 80 m across and the page's jump started as it filled the view, the ship
// sinking into it short of the camera: SINK, sinkAt, still the cruiser's own
// jump's, jumpFlight.js.)
//
// gunCatch(ship, spot, age) → whether the open portal takes the ship now
// gunPull(ship, spot) → a path: { from, c1, c2, to, normal, distance, time, initial, ship }
// gunPullAt(path, t) → the ship t seconds along it (on into the goo past `time`)
// pullHand(path) → the seconds along it the page's jump starts at
// sinkAt(over, speed) → how far past a mouth a ship going in at `speed` is `over` seconds on
// runIn(distance, time, initial, hand?) → a run in to a mouth `distance` off in `time` seconds from
//   `initial` speed, at the DOORSTEP `hand` seconds short of it (HAND: the page's jump starting)
// runAt(run, t) → { s, v }: how far along it and how fast, t seconds on (at the mouth past `time`)

import { T } from '../hyperspace3d/timeline';
import { CROSS, GUN, gunOpen } from './gunPortal';
import { headingTo, noseOf } from './ship';
import { CHASE, FOV, chaseDepth } from './flight';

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

// Where the ship is as the page's jump starts: the page's portal is as tall
// as the view then (jumps/timing.js's portalAt at CROSS.from), so the 3D one
// has to be too, its radius filling half the view from the chase camera
// (going about half a boost there: flight.js's chaseDist). About 2.5 units
// out: the run up to it can be hundreds.
// (how far behind the ship the chase camera rides: past the mouth by this, the camera is on the sheet)
export const CAMERA = chaseDepth(CHASE.dist + CHASE.speed / 2);
// (the run in's last stretch: where the old door, 1.1 across its radius, filled the view; kept, the run's pace with it,
// now the door fits the ship and the ship goes in first, the camera after it through the sheet)
export const DOORSTEP = 1.1 / Math.tan((FOV * Math.PI) / 360) - CAMERA;

// the run in: as fast as it takes over the run up to the doorstep (a cubic
// from its own speed, at most LEAD times the run's mean so it never
// overshoots), then over the last `hand` seconds gathering speed from SLOW
// to FAST times that stretch's mean, into the mouth
const LEAD = 2.2;
const SLOW = 0.8;
const FAST = 1.2;
export function runIn(distance, time, initial, hand = HAND) {
  const d = Math.max(0, distance);
  const h = Math.min(hand, time);
  // (a mouth nearer than the doorstep: the last stretch is its share of it at an even pace)
  const door = time > 0 ? Math.min(DOORSTEP, (d * h) / time) : d;
  const run = time - h;
  const far = d - door;
  const mean = h > 0 ? door / h : 0;
  const v0 = Math.max(0, Math.min(initial || 0, run > 0 ? (LEAD * far) / run : 0));
  return { distance: d, time, run, far, hand: h, v0, slow: SLOW * mean, end: FAST * mean };
}
export function runAt(r, t) {
  if (t <= 0) return { s: 0, v: r.v0 };
  if (t >= r.time) return { s: r.distance, v: r.end };
  if (t < r.run) {
    // (Hermite's cubic from 0 at v0 to `far` at `slow`)
    const u = t / r.run;
    const s = (u ** 3 - 2 * u * u + u) * r.v0 * r.run + (3 * u * u - 2 * u ** 3) * r.far + (u ** 3 - u * u) * r.slow * r.run;
    const v = (3 * u * u - 4 * u + 1) * r.v0 + ((6 * u - 6 * u * u) * r.far) / r.run + (3 * u * u - 2 * u) * r.slow;
    return { s, v };
  }
  const k = t - r.run;
  return { s: r.far + r.slow * k + ((r.end - r.slow) * k * k) / (2 * r.hand), v: r.slow + ((r.end - r.slow) * k) / r.hand };
}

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
  if (off > GUN.reach + along * PULL.funnel) return false;
  // and heading for it, not going by or away
  const d = len(to);
  return d < (spot.r ?? GUN.reach) || dot(noseOf(ship), to) / d >= PULL.cone;
}

// how far past a mouth a ship going in at `speed` is `over` seconds on: it
// slows into the goo and stops at SINK
export const sinkAt = (over, speed) => (over <= 0 ? 0 : SINK * (1 - Math.exp((-over * Math.max(speed, 1)) / SINK)));
export const sinkSpeed = (over, speed) => over <= 0 ? speed : Math.max(speed, 1) * Math.exp((-over * Math.max(speed, 1)) / SINK);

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
  // (a gun's door, which fits the ship, is flown on through; any other mouth, a dock's, is sunk into: dockRun.js)
  return { ship, from, c1, c2, to, normal: [...spot.normal], distance, time, initial, run: runIn(distance, time, initial), through: Boolean(spot.through) };
}

// the page's jump starts as the chase camera crosses the sheet behind the ship, the goo all round it
export const pullHand = (path) => path.time + CAMERA / Math.max(path.run.end, 1e-3);

// the cubic’s point, direction and speed for this rate of change of u
function curve(p, u, du) {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const d = u * u * u;
  const point = [0, 1, 2].map((i) => a * p.from[i] + b * p.c1[i] + c * p.c2[i] + d * p.to[i]);
  const dir = [0, 1, 2].map((i) => 3 * v * v * (p.c1[i] - p.from[i]) + 6 * v * u * (p.c2[i] - p.c1[i]) + 3 * u * u * (p.to[i] - p.c2[i]));
  const l = len(dir);
  return { point, dir: l > 1e-9 ? dir.map((x) => x / l) : p.normal, speed: l * du };
}

export function gunPullAt(path, t) {
  const { ship, distance, time, normal, to, run } = path;
  const k = clamp(t / time, 0, 1);
  // to the doorstep, then gathering speed into the mouth (runIn)
  const { s, v } = runAt(run, t);
  const end = run.end; // (the speed at the mouth)
  let point;
  let dir;
  let speed;
  if (t < time && distance > 1e-6) {
    // (along the curve by its parameter: near the mouth that's the distance to it, the curve coming in straight)
    ({ point, dir, speed } = curve(path, s / distance, v / distance));
  } else if (path.through) {
    // through the door and on at the speed it went in, the camera following it through the sheet
    const over = t - time;
    point = to.map((v, i) => v + normal[i] * end * over);
    dir = normal;
    speed = end;
  } else {
    // into a mouth, slowing into it
    const over = t - time;
    const sunk = sinkAt(over, end);
    point = to.map((v, i) => v + normal[i] * sunk);
    dir = normal;
    speed = sinkSpeed(over, end);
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
    vy: dir[1] * speed,
    slip: [0, 0, 0], // the pull now owns the whole motion
    lift: 0,
    rate: 0,
    tipRate: 0,
    rollRate: 0,
  };
}
