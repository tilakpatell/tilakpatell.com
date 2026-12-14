// The nav map's helm: the ship driven across the chart, the way a van is
// driven round a board game's map. Hold a direction and it comes round onto
// it and goes, leaning into the turn; let go and it settles; click the chart
// and it flies itself there. It moves at the chart's own pace (so far across
// the page a second, whatever the zoom: close in it noses round a station,
// pulled out it crosses sectors), and where it comes to rest is where the
// ship is: the scene puts it there (scene.js's moveTo), parked at a place if
// it stopped beside one. It's the jump drive worked by hand, so what holds
// the jump holds it: no driving while jammed, down, on foot or mid-jump.
// Pure: numbers in and out. A helm is
//   { x, y, z, heading, speed, bank, goal: [x, z] | null, idle }
// heading as ship.js has it (0 is −z, the nose (−sin h, −cos h)); speed in
// map units a second; bank its lean, + to starboard; idle how long it has
// been at rest, in seconds.
//
// HELM
// SHIP_AS, SHIP_AT, SHIP_EASE, SHIP_PX, shipLength(range, r) → how long the
//   ship is drawn, in px, on a chart whose range is `r` px on the page:
//   SHIP_AS map units where the map opens at a place, a little bigger closer
//   in and a little smaller pulled out, between a marker's size and what the
//   stage has room for
// steerHeading({ up, down, left, right }, yaw) → the heading the keys ask
//   for on a chart turned `yaw` (up is away from the eye), or null for none
// helmFrom(ship) → a helm at rest where the ship is
// helmTo(helm, [x, z]) → the helm sent to a point on the chart
// helmStep(helm, { want, dt, range, fence }) → the helm `dt` seconds on:
//   `want` a heading held (the keys', which call off a point it was sent
//   to), `range` the chart's, `fence(x, z)` false where it may not go (the
//   other sector of the map: that's the portal's)
// helmMoving(helm) → whether it's under way or bound somewhere
// helmCan(now) → null when where()'s ship can be driven, or why not:
//   'none' | 'foot' | 'down' | 'jumping' | 'jammed'
// berthFor(helm, places, reach) → the place it has stopped beside, or null:
//   the nearest of `places` ([{ id, at, reach }]) whose edge is within
//   `reach` map units of it on the chart's plane
// berthsOf(rows, sector, sectorOf) → [{ id, at, reach }]: the generated places
//   the chart has (useCharted.js's rows: a planet, a moon, a station, a thing)
//   in the ship's sector (sectorOf(x, y, z) → its key) to stop beside, as the
//   hand-made ones are; never a system, whose reach would take a stop beside
//   one of its worlds for itself, as the hand-made list has none

export const HELM = Object.freeze({
  speed: 0.75, // (ranges a second, flat out: about a third of the stage)
  spool: 0.28, // (seconds from rest to that)
  stop: 0.2, // (and back to rest)
  turn: 7.5, // (radians a second its nose comes round, at most)
  bank: 0.6, // (its lean in a hard turn)
  near: 0.006, // (of a range: it's there)
  settle: 0.3, // (seconds at rest before the ship is put where it stopped)
  snap: 26, // (px: stopped this near a place's edge on the page, it parks at the place)
});

// The ship's size goes by the map's: where the map opens at a place (a range
// of SHIP_AT) it's drawn SHIP_AS map units long, a little over twice a
// station's width (scale.js's stations are about 25 across): the piece on
// the board, the first thing the eye finds and plainly the ship you fitted,
// still a small thing under a world or the sun. As long as a station is wide
// it was too small to be that. From there it grows as
// the chart closes in and shrinks as it pulls out, but by the fourth root of
// what the map does: held to the map's own scale it was a speck as soon as
// the chart showed a whole system, and no ship to see or drive; a marker of
// one size at every zoom was a giant over a small map. Pulled out past where
// it would be a speck it's held at a marker's size, and close in at a size
// the stage has room for. (A real ship is a hundredth of a station and would
// be no pixel at all.)
export const SHIP_AS = 56;
export const SHIP_AT = 210;
export const SHIP_EASE = 0.25;
export const SHIP_PX = Object.freeze({ min: 36, max: 140 });
export function shipLength(range, r = 400) {
  if (!(range > 0) || !(r > 0)) return SHIP_PX.max;
  return Math.max(SHIP_PX.min, Math.min(SHIP_PX.max, (SHIP_AS / SHIP_AT) * r * (SHIP_AT / range) ** SHIP_EASE));
}

const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const toward = (from, to, step) => (Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step);

export function steerHeading({ up = false, down = false, left = false, right = false } = {}, yaw = 0) {
  const a = (right ? 1 : 0) - (left ? 1 : 0); // across the page
  const b = (down ? 1 : 0) - (up ? 1 : 0); // down it
  if (a === 0 && b === 0) return null;
  // (the chart's turn undone: camera.js's cameraUnproject)
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const dx = a * c + b * s;
  const dz = -a * s + b * c;
  return Math.atan2(-dx, -dz) + 0;
}

export const helmFrom = (ship) => ({ x: ship.x, y: Number.isFinite(ship.y) ? ship.y : 0, z: ship.z, heading: Number.isFinite(ship.heading) ? ship.heading : 0, speed: 0, bank: 0, goal: null, idle: 0 });

export const helmTo = (helm, [x, z]) => (Number.isFinite(x) && Number.isFinite(z) ? { ...helm, goal: [x, z], idle: 0 } : helm);

export const helmMoving = (helm) => Boolean(helm) && (helm.speed > 0 || helm.goal !== null);

export function helmStep(helm, { want = null, dt = 0, range = 1, fence = null } = {}) {
  if (!(dt > 0) || !(range > 0)) return helm;
  const top = HELM.speed * range;
  let { x, z, heading, speed, bank } = helm;
  let goal = want === null ? helm.goal : null;
  let cap = top;
  let aim = want;
  if (goal) {
    const dx = goal[0] - x;
    const dz = goal[1] - z;
    const d = Math.hypot(dx, dz);
    if (d <= HELM.near * range) {
      // there: at rest on the point itself
      return { ...helm, x: goal[0], z: goal[1], speed: 0, bank: toward(bank, 0, dt * 4), goal: null, idle: 0 };
    }
    aim = Math.atan2(-dx, -dz);
    cap = Math.min(top, d / HELM.stop); // (it eases in over the last stretch)
  }
  let turned = 0;
  if (aim !== null) {
    const off = wrap(aim - heading);
    // (at rest it comes straight round; under way, at its turn's rate)
    turned = speed > 0 ? Math.max(-HELM.turn * dt, Math.min(HELM.turn * dt, off)) : off;
    heading = wrap(heading + turned);
    // (it holds back while its nose is well off the way it's asked to go, so a turn is an arc, not a slide)
    const along = Math.max(0, Math.cos(wrap(aim - heading)));
    speed = toward(speed, cap * (0.3 + 0.7 * along), (top / HELM.spool) * dt);
  } else {
    speed = toward(speed, 0, (top / HELM.stop) * dt);
  }
  if (speed > top) speed = top;
  const lean = speed > 0 && dt > 0 ? Math.max(-1, Math.min(1, turned / (HELM.turn * dt))) * HELM.bank * Math.min(1, speed / top + 0.3) : 0;
  bank = toward(bank, -lean, dt * 3.2); // (a turn to port: ship.js's headings grow to port, and it leans into the turn)
  let step = speed * dt;
  if (goal) step = Math.min(step, Math.hypot(goal[0] - x, goal[1] - z));
  const nx = x - Math.sin(heading) * step;
  const nz = z - Math.cos(heading) * step;
  if (fence && !fence(nx, nz)) return { ...helm, heading, speed: 0, bank: toward(bank, 0, dt * 4), goal: null, idle: helm.idle + dt };
  const still = speed === 0 && goal === null && want === null;
  return { ...helm, x: nx, z: nz, heading, speed, bank, goal, idle: still ? helm.idle + dt : 0 };
}

export function helmCan(now) {
  if (!now?.ship) return 'none';
  if (now.foot) return 'foot';
  if (now.crashed) return 'down';
  if (now.going?.drive === 'hyper') return 'jumping';
  if (now.interdicted) return 'jammed';
  return null;
}

export function berthsOf(rows, sector, sectorOf) {
  const out = [];
  for (const r of rows ?? []) {
    if (!r?.id || !Array.isArray(r.at) || r.place === 'system') continue;
    if (sectorOf(r.at[0], r.at[1], r.at[2]) !== sector) continue;
    out.push({ id: r.id, at: r.at, reach: r.reach ?? 0 });
  }
  return out;
}

export function berthFor(helm, places, reach) {
  let best = null;
  for (const p of places) {
    if (!p?.at) continue;
    const gap = Math.hypot(p.at[0] - helm.x, p.at[2] - helm.z) - (p.reach ?? 0);
    if (gap <= reach && (!best || gap < best.gap)) best = { id: p.id, gap };
  }
  return best ? best.id : null;
}
