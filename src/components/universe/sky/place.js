// Where the map's sky is seen from: the galaxy's gold heart is a place in
// the universe, and so is every region's light. Pure numbers, tested in
// Node; ../mapSky.js hands them to the sky and ../lighting.js to the shade.
//
// The sky is still the Star Wars galaxy's and home is still where Kashyyyk
// is in it (galaxy/sky.js's setSystem: its bearing to the core and its
// distance over the disc's radius, HOME_BEARING and HOME_OVER, numbers kept
// here so this file knows no other world; ../mapSky.test.js holds them to
// the galaxy's). The heart is HEART_OUT from the home sun along that
// bearing, so the picture at home is the one it was, and flying at the gold
// brings it on.
//
// And home's is one galaxy of many (lib/space/galaxies.js): far from it the
// sky is seen from whichever galaxy the ship is deepest in, that one's heart
// the heart and its colours the band's, and out between them there is no
// band at all, only galaxies, each where it is (./galaxyField.js).
//
// HEART → [x, y, z]; REACH → the disc's radius; BAND_DRIFT → how far a journey changes the band
// HOME_GALAXY → home's, as lib/space/galaxies.js's rows are; BAND_OUT → how many of a galaxy's reaches out its band
//   thins from, and is gone by
// galaxyAt([x, y, z]) → the galaxy a place is deepest in ({ ...galaxy, dist, over })
// DISC_THICK, discOver(galaxy, [x, y, z]) → how far out of its disc a place is (1 at the edge, along its level; a
//   quarter of that far off its level is as far out): what the band fades by
// vantageAt([x, y, z]) → { core: unit [x, y, z], near, side, inside, drift: [x, y, z], band, old, young, galaxy, axis }
//   near and side: sky.js's own curves of the distance over the galaxy's reach; inside: 0 until the last
//   tenth of the way in, 1 at the heart (where the way to it means nothing);
//   drift: the place over BAND_DRIFT, what the band's noise is read at; band: 1 in a galaxy's disc, 0 out
//   between them or well over one; old and young: its heart's light and its arms' (linear); galaxy: its id; axis: its disc's own (unit)
// spaceLightAt([x, y, z]) → { colour: linear [r, g, b], k: 0 … 1 }: the light of space there,
//   the region's and the heart's; nought all through the Core's sector

import { SECTOR } from '../../../lib/space/address';
import { nearestGalaxy } from '../../../lib/space/galaxies';
import { spaceColourAt } from '../../../lib/space/gas';

export const HOME_BEARING = Object.freeze([-0.9374252720097652, 0, 0.3481865296036271]);
export const HOME_OVER = 0.34570656856656423;
export const HEART_OUT = 4 * SECTOR;
export const HEART = Object.freeze(HOME_BEARING.map((v) => v * HEART_OUT));
export const REACH = HEART_OUT / HOME_OVER;
export const BAND_DRIFT = 8 * SECTOR;

// the heart's own light: the band's old gold (sky's `old`, linear), and its arms' blue (its `young`)
const GOLD = Object.freeze([1, 0.64, 0.37]);
const BLUE = Object.freeze([0.46, 0.63, 1]);
export const HOME_GALAXY = Object.freeze({ id: 'G:home', cell: null, name: 'The Home Galaxy', at: HEART, reach: REACH, kind: 'spiral', axis: Object.freeze([0, 1, 0]), arms: 2, wind: 3.4, old: GOLD, young: BLUE, seed: 0.37 });
export const BAND_OUT = Object.freeze([1.6, 3]);
// a disc's thickness each way off its level, of its reach
export const DISC_THICK = 0.25;
// the regions lie on the level: their light thins with height off the plane
const THICK = SECTOR / 2;

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const num = (v) => (Number.isFinite(v) ? v : 0);

export const galaxyAt = (point) => nearestGalaxy(point, { home: HOME_GALAXY });

// (how far out of a galaxy a place is, 1 at its disc's edge: a disc is wide and thin, so a place over its middle is
// out of it long before one as far along its level is)
export function discOver(g, point) {
  const d = [0, 1, 2].map((i) => num(point?.[i]) - g.at[i]);
  const h = d[0] * g.axis[0] + d[1] * g.axis[1] + d[2] * g.axis[2];
  const flat = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - h * h));
  return Math.hypot(flat / g.reach, h / (g.reach * DISC_THICK));
}

export function vantageAt(point) {
  const x = num(point?.[0]);
  const y = num(point?.[1]);
  const z = num(point?.[2]);
  const g = galaxyAt([x, y, z]);
  const v = [g.at[0] - x, g.at[1] - y, g.at[2] - z];
  const d = Math.hypot(v[0], v[1], v[2]);
  const core = d > 1 ? v.map((c) => c / d) : [...HOME_BEARING];
  const over = d / g.reach;
  const n = Math.max(0, 1 - over);
  return {
    core,
    near: n * n * 0.85 + n * 0.15,
    side: Math.min(0.95, Math.max(0, (over - 0.45) * 1.6)),
    inside: 1 - smooth(0, HEART_OUT * 0.1, d),
    drift: [x / BAND_DRIFT, y / BAND_DRIFT, z / BAND_DRIFT],
    band: 1 - smooth(BAND_OUT[0], BAND_OUT[1], discOver(g, [x, y, z])),
    old: [...g.old],
    young: [...g.young],
    galaxy: g.id,
    disc: { eye: v.map((x) => -x / g.reach), reach: g.reach, seed: g.seed, arms: g.arms, wind: g.wind, kind: g.kind },
    axis: g.axis,
  };
}

export function spaceLightAt(point) {
  const x = num(point?.[0]);
  const y = num(point?.[1]);
  const z = num(point?.[2]);
  const field = spaceColourAt(x, z);
  const kf = field.glow * Math.exp(-((y / THICK) ** 2));
  // (the heart's light comes up from a sector in from home, so the Core is lit as it was; another galaxy's heart
  // lights the space round it the same way, in its own colour)
  const g = galaxyAt([x, y, z]);
  const kh = 1 - smooth(0, HEART_OUT - SECTOR, g.dist);
  // (at the heart its gold is all there is; a region's own light fills in as it falls away)
  const kr = kf * (1 - kh);
  const sum = kr + kh;
  if (sum <= 0) return { colour: [...g.old], k: 0 };
  return { colour: [0, 1, 2].map((i) => (field.colour[i] * kr + g.old[i] * kh) / sum), k: Math.min(1, sum) };
}
