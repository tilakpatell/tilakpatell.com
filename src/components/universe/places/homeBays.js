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
//   BAY = { drop, w, r, depth, low }: in the station’s sizes, the bay’s middle under the station’s, its
//     width, its mouth’s reach (r), how far the mouth is out from the bay’s middle and how far under it
//     (the tunnel through the bay’s model is low in it: its mouth at the tunnel’s middle)
//   bayAt(at, size) → [x, y, z]: the bay’s middle, where the map draws it
//   mouthAt(at, size, yaw) → { at, face, r }: its mouth (dockRun.js’s shape), the bay turned by yaw
//     about y (facing (sin yaw, 0, cos yaw), as three.js turns a group)
//   screenUrl(id, tier, mode) → the picture of a station’s page (scripts/home-screens.mjs), in the site’s
//     mode ('light' | 'dark', the page’s html[data-mode]): on its screen inside (homeDress.js), and over
//     the change into the page (WayCover.jsx)
//   homeBerth(u, yaw) → { station, mouth } for dockScene.js: the station { id, name, size, seed,
//     type, family, home, sells, colour }, home: its id; null for anything not a home station
//   FLY_IN = { ahead, reach, nose, speed }; fliesIn(mouth, ship, nose) → whether a ship flown by hand is coming
//     into the mouth: in front of it, no further out than `ahead` of its reaches, within `reach` of one of
//     its middle, its nose (a unit vector) at least `nose` in along it, and moving

import { isHome } from './homePlan';

export const WAY_KEY = 'tp-home-way';
export const WAYS = Object.freeze(['walk', 'page']);
export const wayOf = (raw) => (raw === 'page' ? 'page' : 'walk');
export const otherWay = (way) => (wayOf(way) === 'page' ? 'walk' : 'page');

export const screenUrl = (id, tier = 'high', mode = 'light') => `/textures/universe/home/${id}-${mode === 'dark' ? 'dark' : 'light'}${tier === 'low' ? '-sm' : ''}.webp`;

export const BAY = Object.freeze({ drop: 1.55, w: 0.62, r: 0.17, depth: 0.24, low: 0.095 });
export const FLY_IN = Object.freeze({ ahead: 1.6, reach: 0.8, nose: 0.5, speed: 0.2 });

export const bayAt = (at, size) => [at[0], at[1] - BAY.drop * size, at[2]];

export function mouthAt(at, size, yaw) {
  const [x, y, z] = bayAt(at, size);
  const face = [Math.sin(yaw), 0, Math.cos(yaw)];
  const out = BAY.depth * size;
  return { at: [x + face[0] * out, y - BAY.low * size, z + face[2] * out], face, r: BAY.r * size };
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
