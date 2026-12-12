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
//   mouthAt(at, size, yaw) → { at, face, r }: its mouth (dockRun.js’s shape), the bay turned by yaw
//     about y (facing (sin yaw, 0, cos yaw), as three.js turns a group)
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
  const s = mouth.r / BAY.r;
  const f = mouth.face;
  const l = Math.hypot(f[0], f[2]) || 1;
  const a = [-f[2] / l, 0, f[0] / l];
  const d = [p[0] - mouth.at[0], p[1] - mouth.at[1], p[2] - mouth.at[2]];
  return [(d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / s, (d[0] * a[0] + d[2] * a[2]) / s, d[1] / s];
}
const inHull = ([u, a, y]) => u >= HULL.back && u <= HULL.front && Math.abs(a) <= HULL.half && y >= HULL.low && y <= HULL.high;
const inTunnel = ([u, a, y]) => u >= TUNNEL.back && u <= HULL.front + 1e-9 && Math.abs(a) <= TUNNEL.half && y >= TUNNEL.low && y <= TUNNEL.high;
const solid = (q) => inHull(q) && !inTunnel(q);

export function bayMeets(mouth, from, to) {
  if (!mouth || !from || !to) return null;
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
  const tunnel = inTunnel(q);
  const faces = tunnel
    ? [[Math.abs(c[1]) - TUNNEL.half, [0, -Math.sign(c[1]) || 1, 0]], [TUNNEL.low - c[2], [0, 0, 1]], [c[2] - TUNNEL.high, [0, 0, -1]], [TUNNEL.back - c[0], [1, 0, 0]]]
    : [[c[0] - HULL.back, [-1, 0, 0]], [HULL.front - c[0], [1, 0, 0]], [HULL.half - Math.abs(c[1]), [0, Math.sign(c[1]) || 1, 0]], [c[2] - HULL.low, [0, 0, -1]], [HULL.high - c[2], [0, 0, 1]]];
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

export function mouthAt(at, size, yaw) {
  const [x, y, z] = bayAt(at, size);
  const face = [Math.sin(yaw), 0, Math.cos(yaw)];
  const out = BAY.depth * size;
  return { at: [x + face[0] * out, y - BAY.low * size, z + face[2] * out], face, r: BAY.r * size, deck: BAY.floor * size - REST, room: BAY.back * size - BAY.r * size * 0.45 };
}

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
    mouth: mouthAt(at, u.size, yaw),
  };
}
