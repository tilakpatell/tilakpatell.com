// The six home stations’ landing bays (the site’s own pages round the sun):
// a bay hung under each station on a mast along its axis, turned with the
// station toward you, its mouth lit in the station’s colour. Parked by a
// home station, E lands: the ship is run in through the mouth
// (dockRun.js), and then one of two ways, yours to pick:
//
//   walk   the lift down, and the station’s inside to walk (homePlan.js):
//          its hall, its exhibits, and the screen at the end where the
//          page plays; E there, or R anywhere inside, takes you into it
//   page   straight to the page: the ship into the mouth, the page coming
//          up in the station’s colour as it goes in, your crew on it
//
// The way is asked as you land, not before: while the ship runs in, a chip
// over the HUD shows both, the one you took last time lit (walk the first
// time), and E, a controller’s X, a click or a tap switches it, until the
// ship is in the mouth. The last one taken is kept (WAY_KEY). Flown into the
// mouth by hand, nose in, it lands as E would (fliesIn). Pure.
//
//   WAY_KEY, WAYS: 'walk', 'page'; wayOf(raw) → a way (walk for anything else); otherWay(way)
//   BAY = { drop, w, r, depth, low, floor, back }: in the station’s sizes, the bay’s middle under the station’s, its
//     width, its mouth’s reach (r), how far the mouth is out from the bay’s middle and how far under it
//     (the tunnel through the bay’s model is low in it: its mouth at the tunnel’s middle), the tunnel’s floor
//     under the mouth and its back wall in from the mouth (homeBay.js's TUNNEL, grown: half of 5.07 of the
//     model's 12 across, and 0.24 + 4.5 of them, at the bay's 0.62)
//   bayAt(at, size) → [x, y, z]: the bay’s middle, where the map draws it
//   mouthAt(at, size, yaw, own?) → { at, face, r, deck, room, shape? }: its mouth (dockRun.js’s shape), the bay
//     turned by yaw about y (facing (sin yaw, 0, cos yaw), as three.js turns a group); own: a station with its own
//     hangar (ownBay), whose door is the mouth, in metres (METRE), and whose hull is met (`shape`, hullShape)
//   ownBay(id) → the station's module where it has its own hangar (a berth and a hull), else null
//   ownDoorAt(own) → [x, y, z]: that hull's door's middle in the station's frame before it turns, the hull's middle
//     the station's: the hangar is the station, at its true size
//   ownBall(own) → r: the ball the map's flight meets that station by, inside its hull and clear of its door; null
//     without one
//   hullShape(berth, hull) → { s, hull, tunnel }: the hull's boxes in the mouth's frame, what bayMeets meets
//   screenUrl(id, tier, mode) → the picture of a station’s page (scripts/home-screens.mjs), in the site’s
//     mode ('light' | 'dark', the page’s html[data-mode]): on its screen inside (homeDress.js), and over
//     the change into the page (WayCover.jsx)
//   homeBerth(u, yaw) → { station, mouth } for dockScene.js: the station { id, name, size, seed,
//     type, family, home, sells, colour }, home: its id; null for anything not a home station
//   HULL = { front, back, half, low, high }, TUNNEL = { half, low, high, back }: the bay's hull as a box and the
//     tunnel through it, in its mouth's frame and the station's sizes (along its face, out positive; across it;
//     up), read off homeBay.js's model: about 12 of its units each way, the tunnel 8.2 across and 5.07 high,
//     its middle the mouth's, back to 4.5 behind the model's middle
//   bayMeets(mouth, from, to) → null, or { at, normal, speed } where a ship going from `from` to `to` (points
//     [x, y, z]) runs into the bay's hull rather than through its mouth: its outside, or, flown into the
//     tunnel, its walls, floor, roof and back; normal out of what it met (homeBay.js's model is drawn, not solid:
//     this is what the scene meets it by)
//   FLY_IN = { ahead, reach, nose, speed }; fliesIn(mouth, ship, nose) → whether a ship flown by hand is coming
//     into the mouth: in front of it, no further out than `ahead` of its reaches, within `reach` of one of
//     its middle, its nose (a unit vector) at least `nose` in along it, and moving

import { isHome } from './homePlan';
import { stationOf } from './home';
import { METRE } from '../foot';

export const WAY_KEY = 'tp-home-way';
export const WAYS = Object.freeze(['walk', 'page']);
export const wayOf = (raw) => (raw === 'page' ? 'page' : 'walk');
export const otherWay = (way) => (wayOf(way) === 'page' ? 'walk' : 'page');

export const screenUrl = (id, tier = 'high', mode = 'light') => `/textures/universe/home/${id}-${mode === 'dark' ? 'dark' : 'light'}${tier === 'low' ? '-sm' : ''}.webp`;

export const BAY = Object.freeze({ drop: 1.55, w: 0.62, r: 0.17, depth: 0.24, low: 0.095, floor: 0.131, back: 0.47 });
// (a ship sits this far over the deck, map units: on its gear, not in the floor)
export const REST = 0.08;
export const FLY_IN = Object.freeze({ ahead: 1.6, reach: 0.8, nose: 0.5, speed: 0.2 });
export const HULL = Object.freeze({ front: 0.07, back: -0.55, half: 0.31, low: -0.215, high: 0.405 });
export const TUNNEL = Object.freeze({ half: 0.21, low: -0.131, high: 0.131, back: -0.47 });

// (a point in the mouth's frame, in the station's sizes: along its face, across it, up)
function local(mouth, p) {
  const s = mouth.shape?.s ?? mouth.r / BAY.r;
  const f = mouth.face;
  const l = Math.hypot(f[0], f[2]) || 1;
  const a = [-f[2] / l, 0, f[0] / l];
  const d = [p[0] - mouth.at[0], p[1] - mouth.at[1], p[2] - mouth.at[2]];
  return [(d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / s, (d[0] * a[0] + d[2] * a[2]) / s, d[1] / s];
}
// (a bay's shape as boxes in its mouth's frame { u0, u1, a0, a1, y0, y1 }: what is solid, and what is open in it)
const OLD_BAY = Object.freeze({
  hull: Object.freeze([Object.freeze({ u0: HULL.back, u1: HULL.front, a0: -HULL.half, a1: HULL.half, y0: HULL.low, y1: HULL.high })]),
  tunnel: Object.freeze([Object.freeze({ u0: TUNNEL.back, u1: HULL.front + 1e-9, a0: -TUNNEL.half, a1: TUNNEL.half, y0: TUNNEL.low, y1: TUNNEL.high })]),
});
const inBox = (b, [u, a, y]) => u >= b.u0 && u <= b.u1 && a >= b.a0 && a <= b.a1 && y >= b.y0 && y <= b.y1;
const boxOf = (list, q) => list.find((b) => inBox(b, q)) ?? null;

export function bayMeets(mouth, from, to) {
  if (!mouth || !from || !to) return null;
  const shape = mouth.shape ?? OLD_BAY;
  const solid = (x) => Boolean(boxOf(shape.hull, x)) && !boxOf(shape.tunnel, x);
  const q = local(mouth, from);
  const p = local(mouth, to);
  if (solid(q)) return null;
  // where along the step it first goes in (looked for in short steps, so a quick ship can't go clean through a
  // wall), then halved down to the last point free of the hull
  const at = (k) => q.map((v, i) => v + (p[i] - v) * k);
  const steps = Math.min(64, Math.max(4, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 0.02)));
  let hi = -1;
  for (let i = 1; i <= steps && hi < 0; i++) if (solid(at(i / steps))) hi = i / steps;
  if (hi < 0) return null;
  let lo = hi - 1 / steps;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (solid(at(mid))) hi = mid;
    else lo = mid;
  }
  const c = at(hi);
  // what it met: the face it is least far through. From outside, the hull's faces, out; from in the tunnel,
  // the tunnel's walls, in
  const room = boxOf(shape.tunnel, q);
  const tunnel = Boolean(room);
  const T = room;
  const H = boxOf(shape.hull, c) ?? shape.hull[0];
  const mid = (b) => (b.a0 + b.a1) / 2;
  const faces = tunnel
    ? [[Math.abs(c[1] - mid(T)) - (T.a1 - T.a0) / 2, [0, -Math.sign(c[1] - mid(T)) || 1, 0]], [T.y0 - c[2], [0, 0, 1]], [c[2] - T.y1, [0, 0, -1]], [T.u0 - c[0], [1, 0, 0]]]
    : [[c[0] - H.u0, [-1, 0, 0]], [H.u1 - c[0], [1, 0, 0]], [(H.a1 - H.a0) / 2 - Math.abs(c[1] - mid(H)), [0, Math.sign(c[1] - mid(H)) || 1, 0]], [c[2] - H.y0, [0, 0, -1]], [H.y1 - c[2], [0, 0, 1]]];
  const best = tunnel ? faces.reduce((m, x) => (x[0] > m[0] ? x : m)) : faces.reduce((m, x) => (x[0] < m[0] ? x : m));
  const [nu, na, ny] = best[1];
  const f = mouth.face;
  const l = Math.hypot(f[0], f[2]) || 1;
  const a = [-f[2] / l, 0, f[0] / l];
  const normal = [f[0] * nu + a[0] * na, f[1] * nu + ny, f[2] * nu + a[2] * na];
  const n = Math.hypot(...normal) || 1;
  const pt = from.map((v, i) => v + (to[i] - v) * hi);
  return { at: pt, normal: normal.map((v) => v / n), tunnel };
}

export const bayAt = (at, size) => [at[0], at[1] - BAY.drop * size, at[2]];

// (a station's own hull, as its plan gives it (the dock's frame, metres), in the mouth's frame: out along the face
// from the door's middle, across it, up; the dock's +x is the mouth's −a)
export function hullShape(berth, hull) {
  const d = berth.door;
  const box = (b) => Object.freeze({ u0: b.z0 - d.z, u1: b.z1 - d.z, a0: d.x - b.x1, a1: d.x - b.x0, y0: b.y0 - d.y, y1: b.y1 - d.y });
  return Object.freeze({ s: METRE, hull: Object.freeze(hull.solid.map(box)), tunnel: Object.freeze(hull.open.map(box)) });
}

// A station with its own hangar is that hangar: the owner's hull round its true-size bay (its dome, wings, mast and
// dish his exterior's) is the station, its middle the station's, with no old body over it and no mast (the owner,
// 16 Dec: the hangar "the main big thing", not "the bottom part"). Where its door's middle is, in the station's frame
// before it turns (the station's middle the origin, the face +z, the dock's +x +x), map units; homeHull.js draws the
// hull round it
const boxOfHull = (own) => {
  const all = own.hull.solid;
  const lo = (k) => Math.min(...all.map((b) => b[k]));
  const hi = (k) => Math.max(...all.map((b) => b[k]));
  return { x0: lo('x0'), x1: hi('x1'), y0: lo('y0'), y1: hi('y1'), z0: lo('z0'), z1: hi('z1') };
};
export function ownDoorAt(own) {
  const d = own.berth.door;
  const b = boxOfHull(own);
  return [(d.x - (b.x0 + b.x1) / 2) * METRE, (d.y - (b.y0 + b.y1) / 2) * METRE, (d.z - (b.z0 + b.z1) / 2) * METRE];
}
// the ball the map's flight meets such a station by (ship.js's SOLIDS), map units: round its middle, inside every side
// of its hull and clear of its door, so a run in reaches the door and the walls are met as they are (bayMeets); null
// for a station without its own hangar
export function ownBall(own) {
  if (!own?.hull) return null;
  const b = boxOfHull(own);
  const half = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) / 2;
  const [dx, dy, dz] = ownDoorAt(own);
  return Math.min(half * METRE, Math.hypot(dx, dy, dz) * 0.8);
}

export function mouthAt(at, size, yaw, own = null) {
  const face = [Math.sin(yaw), 0, Math.cos(yaw)];
  if (own?.berth && own.hull) {
    const [dx, dy, dz] = ownDoorAt(own);
    const r = own.berth.reach * METRE;
    const mid = [at[0] + face[0] * dz + face[2] * dx, at[1] + dy, at[2] + face[2] * dz - face[0] * dx];
    return { at: mid, face, r, deck: own.berth.door.y * METRE - REST, room: (own.berth.door.z - own.berth.back) * METRE - r * 0.45, shape: hullShape(own.berth, own.hull) };
  }
  const [x, y, z] = bayAt(at, size);
  const out = BAY.depth * size;
  return { at: [x + face[0] * out, y - BAY.low * size, z + face[2] * out], face, r: BAY.r * size, deck: BAY.floor * size - REST, room: BAY.back * size - BAY.r * size * 0.45 };
}
// a home station's own hangar, by its id (home/index.js's module: its berth and its hull), or null
export const ownBay = (id) => {
  const m = stationOf(id);
  return m?.berth && m.hull ? m : null;
};

export function fliesIn(mouth, ship, nose) {
  if (!mouth || !ship || !nose || !(Math.abs(ship.speed ?? 0) > FLY_IN.speed)) return false;
  const f = mouth.face;
  const d = [ship.x - mouth.at[0], ship.y - mouth.at[1], ship.z - mouth.at[2]];
  const out = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (out < 0 || out > mouth.r * FLY_IN.ahead) return false;
  const off = Math.hypot(d[0] - f[0] * out, d[1] - f[1] * out, d[2] - f[2] * out);
  return off <= mouth.r * FLY_IN.reach && -(nose[0] * f[0] + nose[1] * f[1] + nose[2] * f[2]) >= FLY_IN.nose;
}

function seedOf(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function homeBerth(u, yaw, at) {
  if (!u || !isHome(u.id) || !at) return null;
  return {
    station: { id: u.id, name: u.place, size: 'middle', seed: seedOf(u.id), type: 'home', family: 'own', home: u.id, sells: [], colour: u.accent, to: u.to },
    mouth: mouthAt(at, u.size, yaw, ownBay(u.id)),
  };
}
