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
// HEART → [x, y, z]; REACH → the disc's radius; BAND_DRIFT → how far a journey changes the band
// vantageAt([x, y, z]) → { core: unit [x, y, z], near, side, inside, drift: [x, y, z] }
//   near and side: sky.js's own curves of the distance over REACH; inside: 0 until the last
//   tenth of the way in, 1 at the heart (where the way to it means nothing);
//   drift: the place over BAND_DRIFT, what the band's noise is read at
// spaceLightAt([x, y, z]) → { colour: linear [r, g, b], k: 0 … 1 }: the light of space there,
//   the region's and the heart's; nought all through the Core's sector

import { SECTOR } from '../../../lib/space/address';
import { spaceColourAt } from '../../../lib/space/gas';

export const HOME_BEARING = Object.freeze([-0.9374252720097652, 0, 0.3481865296036271]);
export const HOME_OVER = 0.34570656856656423;
export const HEART_OUT = 4 * SECTOR;
export const HEART = Object.freeze(HOME_BEARING.map((v) => v * HEART_OUT));
export const REACH = HEART_OUT / HOME_OVER;
export const BAND_DRIFT = 8 * SECTOR;

// the heart's own light: the band's old gold (sky's `old`, linear)
const GOLD = Object.freeze([1, 0.64, 0.37]);
// the regions lie on the level: their light thins with height off the plane
const THICK = SECTOR / 2;

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const num = (v) => (Number.isFinite(v) ? v : 0);

export function vantageAt(point) {
  const x = num(point?.[0]);
  const y = num(point?.[1]);
  const z = num(point?.[2]);
  const v = [HEART[0] - x, HEART[1] - y, HEART[2] - z];
  const d = Math.hypot(v[0], v[1], v[2]);
  const core = d > 1 ? v.map((c) => c / d) : [...HOME_BEARING];
  const over = d / REACH;
  const n = Math.max(0, 1 - over);
  return {
    core,
    near: n * n * 0.85 + n * 0.15,
    side: Math.min(0.95, Math.max(0, (over - 0.45) * 1.6)),
    inside: 1 - smooth(0, HEART_OUT * 0.1, d),
    drift: [x / BAND_DRIFT, y / BAND_DRIFT, z / BAND_DRIFT],
  };
}

export function spaceLightAt(point) {
  const x = num(point?.[0]);
  const y = num(point?.[1]);
  const z = num(point?.[2]);
  const field = spaceColourAt(x, z);
  const kf = field.glow * Math.exp(-((y / THICK) ** 2));
  // (the heart's light comes up from a sector in from home, so the Core is lit as it was)
  const d = Math.hypot(HEART[0] - x, HEART[1] - y, HEART[2] - z);
  const kh = 1 - smooth(0, HEART_OUT - SECTOR, d);
  // (at the heart its gold is all there is; a region's own light fills in as it falls away)
  const kr = kf * (1 - kh);
  const sum = kr + kh;
  if (sum <= 0) return { colour: [...GOLD], k: 0 };
  return { colour: [0, 1, 2].map((i) => (field.colour[i] * kr + GOLD[i] * kh) / sum), k: Math.min(1, sum) };
}
