// Where the traffic flies, as plain numbers (no three.js), so it's tested in
// Node. A lane is a gentle curve (a quadratic Bézier: three points in map
// space) that something follows from one end to the other.
//
// laneBetween(rand, { high }) is a lane from beside one place to beside
// another, well above or below the disc the planets sit on (so it never
// meets a planet, a station, the sun or you), or, for the big ships, higher
// still, across the whole map; null when no clear one's found. (Everyday
// traffic keeps to where you are now, below; this is kept for whatever
// wants a long way round.) flybyLane(ship, rand) is traffic that
// comes to you: from ahead of the ship, at its height, past one side of it
// close enough to see (and shoot), and on behind; none when that would take
// it through a planet. laneNear(ship, rand) is the traffic out in deep
// space, where there are no places to go between: across the space ahead
// of you, from one side to the other, near enough to see. convoyLane(ship,
// rand) is a long straight run past you at a good distance, for a convoy;
// meteorLane(ship, rand) a straight run across your path ahead, for a
// stream of rocks; STORM_CLEAR how far any lane a stream of rocks is laid
// along keeps clear of what's solid (past the furthest its rocks scatter).
// Now that the places are far apart (a lane between two would run for
// minutes out of sight), everyday traffic keeps to where you are:
// laneLocal(place, rand) curves round the place you're at, from beside it
// to beside it further round; laneDepart(place, rand) leaves it (or comes
// in to it, flown backwards) straight out into the open. laneDock(place,
// rand) comes in from the open and ends on the place itself, high on one
// side of it (a ship coming in to land, which shrinks into it: dockScale),
// or with `out`, launches from it; only at a place you could land on
// (dockable: a planet, a station, a gas or ice giant; not a star, the
// black hole, a nebula, the Citadel or a gate, as the Star Wars place is).
//
// In three dimensions: the lanes that come to you are laid along the ship's
// own nose (noseFrame: ahead, to its right, its top), so a ship climbing or
// diving meets them ahead of it as a level one does; a level ship's are
// exactly what they always were. Every maker takes, last, the solids to keep
// clear of (SOLIDS, the hand-made map's, unless it's given the ones round
// you out there).
//
// A lane laid by a world that goes round its star goes with it while it is
// flown (worldsNow.js's ride): laneRiders(pts, of, movers) says which of its
// points ride with what. Laid by a world that moves (a port, a place): all of
// them, keeping their offset. Laid round the home system as a whole (`of` the
// home system, whose id is 'home' as the Home station's is): none, for it is
// laid outside the system, past the stations' ring and their reach, and the
// stations never come to it.
// laneRiders(pts, of, movers) → [{ id, at, turn: false }]: `at` each a point of pts
//
// Out among the generated systems, portLane(a, b, ship, rand, solids) runs
// between two of a system's ports (events/life.js), and says where along it
// a group starts so you see it.

import { HOME_RADIUS, MAP_RADIUS, ORDER, POSITIONS, REACH } from './layout';
import { ROCK_SCALE, SUN_SCALE } from './scale';
import { SOLIDS, forward, noseOf } from './ship';
import { byId } from './universes';

const LOW = [40, 60]; // how far above or below the disc everyday traffic flies (clear of the tallest planet and its moons)
const HIGH = [105 * SUN_SCALE, 135 * SUN_SCALE]; // and the big ships (over the ship's ceiling, ship.js, which grew with the home system: scale.js)
const LOCAL = [9, 16]; // how far above or below a place's middle the traffic round it flies (more round a big one)
const LOCAL_HIGH = [21, 35]; // and the big ships
const BIG = 35; // a place reaching further than this is a big one
const FLYBY = { ahead: [20, 30], side: [0.9, 1.8] };
const DOCK = { in: 1.06, lat: [0.5, 1.0], fade: 0.18 }; // where on the body a dock lane ends (of its radius; how high a latitude), and how much of the lane the ship shrinks over
const DOCKABLE = new Set(['planet', 'station', 'gas-giant', 'ice-giant']); // (not the Citadel: a dock lane ends on a round body, and the Citadel's a dome on arms)

export function bezier([a, b, c], t, out = [0, 0, 0]) {
  const u = 1 - t;
  for (let i = 0; i < 3; i++) out[i] = u * u * a[i] + 2 * u * t * b[i] + t * t * c[i];
  return out;
}

// the direction along the lane at t (not normalised)
export function tangent([a, b, c], t, out = [0, 0, 0]) {
  for (let i = 0; i < 3; i++) out[i] = 2 * (1 - t) * (b[i] - a[i]) + 2 * t * (c[i] - b[i]);
  return out;
}

export function laneLength(pts, steps = 24) {
  let len = 0;
  let prev = bezier(pts, 0);
  for (let i = 1; i <= steps; i++) {
    const p = bezier(pts, i / steps);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    prev = p;
  }
  return len;
}

// how close the lane comes to anything solid, past its surface (negative: through it)
export function clearance(pts, solids = SOLIDS, steps = 40) {
  let min = Infinity;
  for (let i = 0; i <= steps; i++) {
    const p = bezier(pts, i / steps);
    for (const o of solids) min = Math.min(min, Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) - o.r);
  }
  return min;
}

const between = (rand, [a, b]) => a + rand() * (b - a);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// The ship's own frame: f along its nose, r to its right, u its top. Level
// (no pitch), exactly from forward(heading), as every lane's always been
// laid; pitched, f is its nose and r stays level across it (its roll
// doesn't tip the lanes), but all but straight up or down, where across the
// nose is the heading's own right
export function noseFrame(ship) {
  const [fx, fz] = forward(ship.heading);
  if (!ship.pitch) return { f: [fx, 0, fz], r: [-fz, 0, fx], u: [0, 1, 0] };
  const f = noseOf(ship);
  const r = Math.abs(f[1]) > 0.99 ? [-fz, 0, fx] : norm3([-f[2], 0, f[0]]); // (f × up)
  return { f, r, u: cross3(r, f) };
}

// A pitched ship's lane: the level maker's, made for the same ship turned
// level at the middle of things facing −z (where its frame is the axes),
// with the solids brought into that frame, and its points carried back out
// along the nose (ahead along f, to the side along r, a rise along u).
// make(level, solids) → points | null
export function alongNose(ship, solids, make) {
  const { f, r, u } = noseFrame(ship);
  const at = [ship.x, ship.y, ship.z];
  const into = (p) => {
    const d = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
    return [dot3(d, r), dot3(d, u), -dot3(d, f)];
  };
  const out = (q) => [0, 1, 2].map((i) => at[i] + r[i] * q[0] + u[i] * q[1] - f[i] * q[2]);
  const lane = make({ ...ship, x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 }, solids.map((o) => ({ ...o, at: into(o.at) })));
  return lane && lane.map(out);
}

// a point beside a place, out past its moons, at height y
function beside(id, rand, y) {
  const [x, , z] = POSITIONS[id];
  const a = rand() * Math.PI * 2;
  const d = REACH[id] + 6 + rand() * 10;
  return [x + Math.cos(a) * d, y, z + Math.sin(a) * d];
}

// place: { at: [x, y, z], reach }
export function laneLocal(place, rand, { high = false } = {}, solids = SOLIDS) {
  const side = rand() < 0.5 ? -1 : 1;
  const y = place.at[1] + side * between(rand, high ? LOCAL_HIGH : LOCAL) * (place.reach > BIG ? 1.6 : 1);
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2;
    const b = a + (rand() < 0.5 ? -1 : 1) * (Math.PI / 3 + rand() * (Math.PI * 5) / 9); // 60–160° round
    const d0 = place.reach + 3.5 + rand() * 10;
    const d2 = place.reach + 3.5 + rand() * 10;
    const p0 = [place.at[0] + Math.cos(a) * d0, y, place.at[2] + Math.sin(a) * d0];
    const p2 = [place.at[0] + Math.cos(b) * d2, y + (rand() - 0.5) * 3.5, place.at[2] + Math.sin(b) * d2];
    // the middle bows out, away from the place, so the curve goes round it
    const m = (a + b) / 2;
    const dm = Math.max(d0, d2) + place.reach * 0.35 + 3.5;
    const pts = [p0, [place.at[0] + Math.cos(m) * dm, y + side * rand() * 2.6, place.at[2] + Math.sin(m) * dm], p2];
    if (clearance(pts, solids) > 0.6) return pts;
  }
  return null;
}

// (`options` as laneLocal's, none of them its own: traffic gives either the same)
export function laneDepart(place, rand, options, solids = SOLIDS) {
  const side = rand() < 0.5 ? -1 : 1;
  const y = place.at[1] + side * between(rand, LOCAL);
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2;
    const d0 = place.reach + 3.5 + rand() * 7;
    const far = d0 + 400 + rand() * 300;
    const p0 = [place.at[0] + Math.cos(a) * d0, y, place.at[2] + Math.sin(a) * d0];
    const p2 = [place.at[0] + Math.cos(a + 0.2) * far, y + (rand() - 0.5) * 21, place.at[2] + Math.sin(a + 0.2) * far];
    const pts = rand() < 0.5 ? [p0, [(p0[0] + p2[0]) / 2, y, (p0[2] + p2[2]) / 2], p2] : [p2, [(p0[0] + p2[0]) / 2, y, (p0[2] + p2[2]) / 2], p0];
    if (clearance(pts, solids) > 0.6) return pts;
  }
  return null;
}

export function laneBetween(rand, { high = false } = {}) {
  const side = rand() < 0.5 ? -1 : 1;
  if (high) {
    // the big ships: right across the map, high up, slowly (and clear of
    // the giants out there, whose tops reach that high: a few chords tried)
    for (let tries = 0; tries < 24; tries++) {
      const a = rand() * Math.PI * 2;
      const b = a + Math.PI * (0.65 + rand() * 0.7);
      const r = MAP_RADIUS * (0.75 + rand() * 0.35);
      const y = side * between(rand, HIGH);
      const p0 = [Math.cos(a) * r, y, Math.sin(a) * r];
      const p2 = [Math.cos(b) * r, y + (rand() - 0.5) * 8, Math.sin(b) * r];
      const pts = [p0, [(p0[0] + p2[0]) * 0.3, y, (p0[2] + p2[2]) * 0.3], p2];
      if (clearance(pts) > 1) return pts;
    }
    return null;
  }
  // between two places, bowed out to one side; with a dozen worlds and the
  // wonders out there the straight way between two of them can run through
  // a third, so a few pairs are tried, and the first that's clear of
  // everything flies (none clear: null, and nothing flies)
  for (let tries = 0; tries < 24; tries++) {
    const i = Math.floor(rand() * ORDER.length);
    let j = Math.floor(rand() * (ORDER.length - 1));
    if (j >= i) j += 1;
    const y = side * between(rand, LOW);
    const p0 = beside(ORDER[i], rand, y);
    const p2 = beside(ORDER[j], rand, y + (rand() - 0.5) * 8);
    // the middle bows out to one side, and a little further from the disc
    const mx = (p0[0] + p2[0]) / 2;
    const mz = (p0[2] + p2[2]) / 2;
    const dx = p2[0] - p0[0];
    const dz = p2[2] - p0[2];
    const len = Math.hypot(dx, dz) || 1;
    const bow = (rand() - 0.5) * 0.5 * len;
    const pts = [p0, [mx - (dz / len) * bow, y + side * rand() * 8, mz + (dx / len) * bow], p2];
    if (clearance(pts) > 1) return pts;
  }
  return null;
}

// ship: { x, y, z, heading }. Half the time it crosses in front of the
// nose (so a shot timed right will hit it), otherwise it comes from ahead and
// passes close beside the ship. A few shapes of each are tried, on both
// sides: from straight on to peeling away wide and early (behind the ship
// there's often the planet it just left); the first that's clear of
// everything wins.
const SHAPES = [
  { behind: 14, sweep: 2.5, rise: -0.3 },
  { behind: 9, sweep: 6, rise: 1.2 },
  { behind: 5, sweep: 10, rise: 2.5 },
];
const CROSS = [4.5, 7, 10]; // how far ahead of the nose a crossing passes
export function laneNear(ship, rand, solids = SOLIDS) {
  if (ship.pitch) return alongNose(ship, solids, (level, near) => laneNear(level, rand, near));
  const [fx, fz] = forward(ship.heading);
  const rx = -fz;
  const rz = fx;
  for (let i = 0; i < 6; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const ahead = 30 + rand() * 70;
    const off = 18 + rand() * 30;
    const y = ship.y + (rand() - 0.5) * 16;
    const p0 = [ship.x + fx * ahead + rx * side * off, y, ship.z + fz * ahead + rz * side * off];
    const p2 = [ship.x + fx * (ahead * 0.4 - 25) - rx * side * off, y + (rand() - 0.5) * 6, ship.z + fz * (ahead * 0.4 - 25) - rz * side * off];
    const p1 = [(p0[0] + p2[0]) / 2 + fx * 10, (p0[1] + p2[1]) / 2, (p0[2] + p2[2]) / 2 + fz * 10];
    const pts = [p0, p1, p2];
    if (clearance(pts, solids) > 2) return pts;
  }
  return null;
}

export function convoyLane(ship, rand, solids = SOLIDS) {
  if (ship.pitch) return alongNose(ship, solids, (level, near) => convoyLane(level, rand, near));
  const [fx, fz] = forward(ship.heading);
  const rx = -fz;
  const rz = fx;
  for (let i = 0; i < 8; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const off = 7 + rand() * 6; // to one side of you
    const y = ship.y - 0.6 + rand() * 1.4;
    // from well ahead to well behind, past you
    const p0 = [ship.x + fx * 55 + rx * side * off, y, ship.z + fz * 55 + rz * side * off];
    const p2 = [ship.x - fx * 45 + rx * side * (off + 6), y, ship.z - fz * 45 + rz * side * (off + 6)];
    const pts = [p0, [(p0[0] + p2[0]) / 2, y, (p0[2] + p2[2]) / 2], p2];
    if (clearance(pts, solids) > 1.5) return pts;
  }
  return null;
}

// A meteor stream's run (meteors.js): straight across the ship's path, well
// ahead, from far out on one side to far out on the other, at the ship's
// height or near it, clear of anything solid; [from, to], or null when
// nothing fits (the ship's in among the planets)
// (clear: the rocks scatter four across the lane and three up, and are up to 0.7 wide, each grown by ROCK_SCALE
// since 2026-12-09, meteors.js: the furthest a rock's edge goes from the lane, 17.1, and room past it,
// proofs/Proofs/Grown.lean's storm_clear. The band ahead it's laid in, 25 deep till then, deepens by ROCK_SCALE
// too, so a stream that many times wider has as much room to step round what's in its way: 25 deep, it could
// not clear a rock where it would have gone)
export const STORM_CLEAR = 6 * ROCK_SCALE; // (any lane a storm of rocks is laid along: a comet's shower and a tide's debris too, sweeps.js)
const METEORS = { ahead: [50, 50 + 25 * ROCK_SCALE], side: 70, rise: 2, clear: STORM_CLEAR };
export function meteorLane(ship, rand, solids = SOLIDS) {
  if (ship.pitch) return alongNose(ship, solids, (level, near) => meteorLane(level, rand, near));
  const [fx, fz] = forward(ship.heading);
  const rx = -fz;
  const rz = fx;
  for (let i = 0; i < 6; i++) {
    const ahead = between(rand, METEORS.ahead);
    const side = rand() < 0.5 ? -1 : 1;
    const y = ship.y + (rand() * 2 - 1) * METEORS.rise;
    const from = [ship.x + fx * ahead + rx * side * METEORS.side, y, ship.z + fz * ahead + rz * side * METEORS.side];
    const to = [ship.x + fx * ahead - rx * side * METEORS.side, y, ship.z + fz * ahead - rz * side * METEORS.side];
    const mid = [(from[0] + to[0]) / 2, y, (from[2] + to[2]) / 2];
    if (clearance([from, mid, to], solids) > METEORS.clear) return [from, to];
  }
  return null;
}

export function flybyLane(ship, rand, { cross = rand() < 0.5 } = {}, solids = SOLIDS) {
  if (ship.pitch) return alongNose(ship, solids, (level, near) => flybyLane(level, rand, { cross }, near));
  const [fx, fz] = forward(ship.heading);
  const rx = -fz; // the ship's right
  const rz = fx;
  const first = rand() < 0.5 ? -1 : 1;
  const ahead = between(rand, FLYBY.ahead);
  const offset = between(rand, FLYBY.side);
  const y = ship.y + 0.15 + rand() * 0.35;
  const through = (p0, p1, p2) => [p0, [0, 1, 2].map((i) => 2 * p1[i] - (p0[i] + p2[i]) / 2), p2]; // the middle point pulls the curve through p1 halfway along
  if (cross) {
    for (const d of CROSS) {
      for (const sign of [first, -first]) {
        const p0 = [ship.x + fx * (d + 8) + rx * sign * 12, y + 0.4, ship.z + fz * (d + 8) + rz * sign * 12];
        const p1 = [ship.x + fx * d, y, ship.z + fz * d];
        const p2 = [ship.x + fx * (d - 6) - rx * sign * 12, y + 0.2, ship.z + fz * (d - 6) - rz * sign * 12];
        const pts = through(p0, p1, p2);
        if (clearance(pts, solids) > 0.6) return pts;
      }
    }
  }
  for (const shape of SHAPES) {
    for (const sign of [first, -first]) {
      const side = sign * offset;
      const p0 = [ship.x + fx * ahead + rx * side * 3, y + 0.6, ship.z + fz * ahead + rz * side * 3];
      const p1 = [ship.x + rx * side, y, ship.z + rz * side]; // where it passes the ship
      const p2 = [ship.x - fx * shape.behind + rx * side * shape.sweep, y + shape.rise, ship.z - fz * shape.behind + rz * side * shape.sweep];
      const pts = through(p0, p1, p2);
      if (clearance(pts, solids) > 0.6) return pts;
    }
  }
  return null;
}

// whether ships come in to land at a place (and launch from it)
export const dockable = (place) => DOCKABLE.has(place?.kind ?? 'planet') && !byId(place?.id)?.portal;

// the radius of the place's own body (not its moons): its solid, or half its reach
const bodyOf = (place, solids = SOLIDS) => solids.find((o) => o.id === place.id)?.r ?? place.reach * 0.5;

// how big a ship on a dock lane is drawn, at `k` along it (0…1): one coming
// in shrinks into the body over the last stretch, one launching grows out
// of it over the first; anything else is full size
// (a smoothstep of k from a to b; at module level, not a closure made on
// every call, once per traffic group per frame)
const ramp = (k, a, b) => {
  const x = Math.min(1, Math.max(0, (k - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
export function dockScale(dock, k) {
  if (dock === 'in') return 1 - ramp(k, 1 - DOCK.fade, 1);
  if (dock === 'out') return ramp(k, 0, DOCK.fade);
  return 1;
}

// how close the lane comes to anything solid over part of it (t from `a` to `b`)
function clearanceOver(pts, solids, a, b, steps = 32) {
  let min = Infinity;
  for (let i = 0; i <= steps; i++) {
    const p = bezier(pts, a + ((b - a) * i) / steps);
    for (const o of solids) min = Math.min(min, Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) - o.r);
  }
  return min;
}

// A lane in to `place` from the open, ending on its body high on one side
// (north or south, clear of the moons' plane): from well out beside it,
// above or below the disc, curving in and down on to it. With `out`, the
// same flown the other way: a launch. Clear of everything else all the way,
// and of the place itself until the last stretch (the first, launching).
// Null when nothing clear can be found, or the place isn't one to land on.
export function laneDock(place, rand, { out = false } = {}, solids = SOLIDS) {
  if (!dockable(place)) return null;
  const r = bodyOf(place, solids);
  const side = rand() < 0.5 ? -1 : 1;
  const others = solids.filter((o) => o.id !== place.id && !o.id.startsWith(`${place.id}-`));
  const own = solids.filter((o) => o.id === place.id);
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2;
    const b = a + (rand() - 0.5) * 1.2;
    const d0 = place.reach + 8 + rand() * 14;
    const y0 = place.at[1] + side * between(rand, LOCAL) * (place.reach > BIG ? 1.6 : 1);
    const p0 = [place.at[0] + Math.cos(a) * d0, y0, place.at[2] + Math.sin(a) * d0];
    const lat = side * between(rand, DOCK.lat);
    const p2 = [place.at[0] + Math.cos(b) * r * DOCK.in * Math.cos(lat), place.at[1] + Math.sin(lat) * r * DOCK.in, place.at[2] + Math.sin(b) * r * DOCK.in * Math.cos(lat)];
    // the middle: half way in, and still well above (or below) the body
    const m = (a + b) / 2;
    const dm = r + (d0 - r) * 0.5;
    const p1 = [place.at[0] + Math.cos(m) * dm, (y0 + p2[1]) / 2 + side * (r * 0.3 + 1.5), place.at[2] + Math.sin(m) * dm];
    const pts = out ? [p2, p1, p0] : [p0, p1, p2];
    if (clearance(pts, others) < 0.6) continue;
    if (own.length && clearanceOver(pts, own, out ? 0.3 : 0, out ? 1 : 0.7) < 0.3) continue;
    return pts;
  }
  return null;
}

// Between a generated system's ports (events/life.js's: its stations, lane
// 4a's rigs, shipyards and fleets, its planets): a lane from beside one,
// a.reach + 6 to 16 out on the side towards the other, to beside the other,
// bowed out a little (more on each try, so it gets round the star or a
// planet between), clear of `solids` by PORT.clear all the way. A port is
// { at, reach }. k0 is where along it a group starts so the ship sees it:
// the point of it nearest the ship that is at least PORT_NEAR[0] off, or
// null when none is within PORT_NEAR[1] (or there's no ship).
// portLane(a, b, ship, rand, solids) → { pts: [p0, p1, p2], k0 } | null
export const PORT_NEAR = [60, 300];
const PORT = { beside: [6, 16], spread: 0.9, bow: [0.05, 0.25], grow: 0.25, tries: 10, clear: 1, spacing: 8, seen: 20 };

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// the furthest a quadratic's point moves for a step of `1 / n` along it
const stepOf = ([a, b, c], n) => (2 * Math.max(Math.hypot(...sub3(b, a)), Math.hypot(...sub3(c, b)))) / n;

// whether the lane is clear of every solid by `margin`: only what comes near
// the box its points make is looked at (the curve keeps inside them), each a
// step apart along it at most, and a step's worth less clear than it looks
// between two looks
function clearBy(pts, solids, margin) {
  const lo = [0, 1, 2].map((i) => Math.min(pts[0][i], pts[1][i], pts[2][i]));
  const hi = [0, 1, 2].map((i) => Math.max(pts[0][i], pts[1][i], pts[2][i]));
  const near = solids.filter((o) => Math.hypot(...[0, 1, 2].map((i) => Math.max(lo[i] - o.at[i], 0, o.at[i] - hi[i]))) - o.r <= margin);
  if (!near.length) return true;
  const n = Math.max(8, Math.ceil(stepOf(pts, 1) / PORT.spacing));
  return clearance(pts, near, n) - stepOf(pts, n) / 2 > margin;
}

// a point beside a port, on the side towards `dir` (a unit vector), give or take
function besideOf(port, dir, rand) {
  const d = norm3(dir.map((v) => v + (rand() * 2 - 1) * PORT.spread));
  const r = port.reach + between(rand, PORT.beside);
  return [0, 1, 2].map((i) => port.at[i] + d[i] * r);
}

// where along the lane the ship first sees a group start: see portLane
function seenFrom(pts, ship) {
  if (!ship) return null;
  const at = [ship.x, ship.y ?? 0, ship.z];
  const n = Math.min(400, Math.max(24, Math.ceil(stepOf(pts, 1) / PORT.seen)));
  const p = [0, 0, 0];
  let k0 = null;
  let best = Infinity;
  for (let i = 0; i <= n; i++) {
    const d = Math.hypot(...sub3(bezier(pts, i / n, p), at));
    if (d >= PORT_NEAR[0] && d < best) {
      best = d;
      k0 = i / n;
    }
  }
  return best <= PORT_NEAR[1] ? k0 : null;
}

export function portLane(a, b, ship, rand, solids = SOLIDS) {
  const ab = sub3(b.at, a.at);
  if (!Math.hypot(...ab)) return null;
  const dir = norm3(ab);
  for (let i = 0; i < PORT.tries; i++) {
    const p0 = besideOf(a, dir, rand);
    const p2 = besideOf(b, dir.map((v) => -v), rand);
    const chord = sub3(p2, p0);
    const len = Math.hypot(...chord);
    // a way square to the chord, any way round it
    const e1 = norm3(Math.abs(chord[1]) > 0.99 * len ? cross3(chord, [1, 0, 0]) : cross3(chord, [0, 1, 0]));
    const e2 = norm3(cross3(e1, chord));
    const turn = rand() * Math.PI * 2;
    const bow = len * between(rand, PORT.bow) * (1 + i * PORT.grow);
    const p1 = [0, 1, 2].map((k) => (p0[k] + p2[k]) / 2 + (e1[k] * Math.cos(turn) + e2[k] * Math.sin(turn)) * bow);
    const pts = [p0, p1, p2];
    if (clearBy(pts, solids, PORT.clear)) return { pts, k0: seenFrom(pts, ship) };
  }
  return null;
}

// (the home system as a place is no world: its id is the Home station's, and a lane round it is not that station's)
export function laneRiders(pts, of, movers) {
  if (!pts || !of || (of.id === 'home' && of.kind !== 'station' && of.reach === HOME_RADIUS)) return [];
  return movers.includes(of.id) ? pts.map((at) => ({ id: of.id, at, turn: false })) : [];
}
