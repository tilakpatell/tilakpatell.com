// C-137's map, as Rick's scanner shows it: the colours, how a place is
// fitted into the canvas, and the games marked on it. Pure, so it's tested
// in Node; ./mapDraw.js draws with it (the HUD's corner map and the town
// map, ./TownMap.jsx), and RmWorld feeds it.
//
//   SCAN                       the scanner's colours
//   fitWindow(area, w, h, pad) → { k, ox, oz }   metres to canvas pixels, the area as large as fits, centred
//   streetWindow(street, at, aspect, wide) → the part of the street the corner map shows round `at`
//   MAP_GAMES                  every game in C-137 the map marks: its name, 2D or 3D, its spot, its thing to do
//   gameMarks(area, done)      the games in `area`, where each is and whether it's done
//   legendOf(done)             every game, grouped by where it is, for the town map's list
//   WHERE                      what each area is called on the list

import { HOTSPOTS } from './rules';

// a scanner's night-green: a dark field, lime lines, the show's colours kept for what's built
export const SCAN = Object.freeze({
  field: '#06150f',
  grid: 'rgba(157, 255, 90, 0.09)',
  lawn: '#173f26',
  yard: '#14361f',
  park: '#1d5130',
  water: '#2aa8d8',
  road: '#1f2833',
  walk: '#4c5a52',
  line: '#9dff5a',
  ink: '#030b08',
  floor: '#0d241b',
  gold: '#ffd23a',
  seed: '#ffb43a',
  morty: '#f3d84b',
  hunter: '#ff3a3a',
  door: '#e8fff0',
  done: '#5f7a6a',
  label: '#d8ffe4',
});

// the area [x0, x1] × [z0, z1] fitted inside a w × h canvas, `pad` pixels in
// from every edge, as large as it goes and centred: the scale k (pixels a
// metre) and where the origin lands (`fitInside` in proofs/Proofs/Arcade.lean:
// every point of the area lands inside the padded canvas)
export function fitWindow(area, w, h, pad = 0) {
  const k = Math.min((w - pad * 2) / (area.x1 - area.x0), (h - pad * 2) / (area.z1 - area.z0));
  return { k, ox: w / 2 - ((area.x0 + area.x1) / 2) * k, oz: h / 2 - ((area.z0 + area.z1) / 2) * k };
}

// The street, out to the town's hedges, is too big for the corner map to
// show whole: a window `wide` metres across round `at`, as tall as the
// canvas has it (`aspect`, its width over its height), slid in from the
// hedges rather than past them.
export function streetWindow(street, at, aspect, wide) {
  const w = Math.min(wide, street.x1 - street.x0);
  const h = Math.min(w / aspect, street.z1 - street.z0);
  const cx = Math.min(street.x1 - w / 2, Math.max(street.x0 + w / 2, at.x));
  const cz = Math.min(street.z1 - h / 2, Math.max(street.z0 + h / 2, at.z));
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - h / 2, z1: cz + h / 2 };
}

// Every game in C-137 the map marks: `spot` is the hotspot it's played at
// (null for the cruiser's chase, marked where the cruiser is), `task` the
// thing to do it ticks off (null for Plumbus Smash, whose win is the
// adventure's), `icon` how the map draws it, `kind` whether it's played on
// a screen (2D) or in the world (3D).
export const MAP_GAMES = [
  { id: 'seedrush', name: 'Mega Seed rush', kind: '3D', spot: 'seedrush', task: 'seedrush', icon: 'seed' },
  { id: 'errands', name: 'Errands', kind: '3D', spot: 'courier1', task: 'errands', icon: 'parcel' },
  { id: 'pond', name: 'Skip a stone', kind: '3D', spot: 'pond', task: 'pond', icon: 'stone' },
  { id: 'posters', name: 'The missing-cat posters', kind: '3D', spot: 'poster1', task: 'posters', icon: 'poster' },
  { id: 'sauce', name: 'The Szechuan sauce rush', kind: '3D', spot: 'sz-guard', task: 'sauce', icon: 'sauce' },
  { id: 'chase', name: 'The cruiser’s chase', kind: '3D', spot: null, task: 'fly', icon: 'ship' },
  { id: 'rickall', name: 'Total Rickall', kind: '3D', spot: 'egg', task: 'rickall', icon: 'egg' },
  { id: 'portalpanic', name: 'Portal panic', kind: '3D', spot: 'portalpanic', task: 'portalpanic', icon: 'cabinet' },
  { id: 'quiz', name: 'Mr. Goldenfold’s pop quiz', kind: '2D', spot: 'quiz', task: 'quiz', icon: 'quiz' },
  { id: 'roy', name: 'Roy: A Life Well Lived', kind: '3D', spot: 'roy', task: 'roy', icon: 'cabinet' },
  { id: 'mortyball', name: 'Space Mortyball', kind: '2D', spot: 'cabinet1', task: 'mortyball', icon: 'cabinet' },
  { id: 'plumbus', name: 'Plumbus Smash', kind: '2D', spot: 'cabinet2', task: null, icon: 'cabinet' },
  { id: 'crush', name: 'Cronenberg Crush', kind: '2D', spot: 'cabinet3', task: 'crush', icon: 'cabinet' },
];

export const WHERE = Object.freeze({
  street: 'Round town',
  szechuan: 'Szechuan Palace, on the shop row',
  house: 'The Smith house',
  garage: 'Rick’s garage',
  school: 'Harry Herpson High',
  arcade: 'Blips and Chitz, through the portal',
});
const ORDER = Object.keys(WHERE);
const SPOT = new Map(HOTSPOTS.map((h) => [h.id, h]));
const areaOf = (g) => (g.spot ? SPOT.get(g.spot)?.area : 'street');

export function gameMarks(area, done = []) {
  return MAP_GAMES.filter((g) => g.spot && SPOT.get(g.spot)?.area === area).map((g) => {
    const h = SPOT.get(g.spot);
    return { id: g.id, name: g.name, icon: g.icon, x: h.x, z: h.z, done: Boolean(g.task && done.includes(g.task)) };
  });
}

export function legendOf(done = []) {
  return ORDER.map((area) => ({
    area,
    where: WHERE[area],
    games: MAP_GAMES.filter((g) => areaOf(g) === area).map((g) => ({ id: g.id, name: g.name, kind: g.kind, icon: g.icon, done: Boolean(g.task && done.includes(g.task)) })),
  })).filter((r) => r.games.length);
}
