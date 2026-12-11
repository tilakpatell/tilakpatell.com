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
// ship is in the mouth. The last one taken is kept (WAY_KEY). Pure.
//
//   WAY_KEY, WAYS: 'walk', 'page'; wayOf(raw) → a way (walk for anything else); otherWay(way)
//   BAY = { drop, w, r, depth }: in the station’s sizes, the bay’s middle under the station’s, its
//     width, its mouth’s reach (r) and how far the mouth is out from the bay’s middle
//   bayAt(at, size) → [x, y, z]: the bay’s middle, where the map draws it
//   mouthAt(at, size, yaw) → { at, face, r }: its mouth (dockRun.js’s shape), the bay turned by yaw
//     about y (facing (sin yaw, 0, cos yaw), as three.js turns a group)
//   screenUrl(id, tier, mode) → the picture of a station’s page (scripts/home-screens.mjs), in the site’s
//     mode ('light' | 'dark', the page’s html[data-mode]): on its screen inside (homeDress.js), and over
//     the change into the page (WayCover.jsx)
//   homeBerth(u, yaw) → { station, mouth } for dockScene.js: the station { id, name, size, seed,
//     type, family, home, sells, colour }, home: its id; null for anything not a home station

import { isHome } from './homePlan';

export const WAY_KEY = 'tp-home-way';
export const WAYS = Object.freeze(['walk', 'page']);
export const wayOf = (raw) => (raw === 'page' ? 'page' : 'walk');
export const otherWay = (way) => (wayOf(way) === 'page' ? 'walk' : 'page');

export const screenUrl = (id, tier = 'high', mode = 'light') => `/textures/universe/home/${id}-${mode === 'dark' ? 'dark' : 'light'}${tier === 'low' ? '-sm' : ''}.webp`;

export const BAY = Object.freeze({ drop: 1.55, w: 0.62, r: 0.17, depth: 0.24 });

export const bayAt = (at, size) => [at[0], at[1] - BAY.drop * size, at[2]];

export function mouthAt(at, size, yaw) {
  const [x, y, z] = bayAt(at, size);
  const face = [Math.sin(yaw), 0, Math.cos(yaw)];
  const out = BAY.depth * size;
  return { at: [x + face[0] * out, y, z + face[2] * out], face, r: BAY.r * size };
}

// Entering the open face between physics frames, including a fast crossing
// whose endpoints are both outside its radius. A launch crosses it outward.
export function crossesMouth(from, to, { at, face, r }) {
  const dx = from.x - at[0], dy = from.y - at[1], dz = from.z - at[2];
  const vx = to.x - from.x, vy = to.y - from.y, vz = to.z - from.z;
  const start = dx * face[0] + dy * face[1] + dz * face[2];
  const inward = -(vx * face[0] + vy * face[1] + vz * face[2]);
  if (start < 0 || inward <= 0 || start > inward) return false;
  const t = start / inward;
  return Math.hypot(dx + t * vx, dy + t * vy, dz + t * vz) <= r;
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
