// The Curve's stars, as numbers. The Curve is a universe of its own, so its
// sky is not ours: no catalogue has it. Its stars are made from one seed,
// the way a sky is made: each a star of a spectral class at a distance, and
// what arrives of its light is the class's falling with the square of how
// far it is (lib/space/starSky.js's starStops, the rule the universe map's
// far stars and the galaxy's atlas keep). So most are faint and a few are
// bright, in the count a real sky has, and none is placed by eye. Three in
// five lie in a disc, the Curve's band (sky.js bakes its gas and dust along
// the same great circle); the rest are everywhere.
//
// BAND_AXIS: the pole of the band's great circle (unit)
// CLASSES: [{ cls, share, hex }]: how many of each class, and its colour
// COUNT: how many a level draws; starCount(level) → that, High's for anything else
// curveStars(n, { seed, keep }) → { count, dirs (3 a star), stops, tints (3 a star, linear), seeds }:
//   n stars made, the brightest first, the first `keep` of them kept (all, by default)

import { seeded } from '../../lib/seeded';
import { lumOf, starSeen, starStops, starTint } from '../../lib/space/starSky';

const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
export const BAND_AXIS = Object.freeze(unit([0.11, 0.88, 0.46]));

// (the classes a sky shows, not the classes space holds: the bright ones are seen from much further, so they
// are far more of what is seen than of what there is; the colours are the classes' own)
export const CLASSES = Object.freeze([
  { cls: 'M', share: 0.3, hex: '#ffcc8f' },
  { cls: 'K', share: 0.24, hex: '#ffd9b0' },
  { cls: 'G', share: 0.18, hex: '#fff1dc' },
  { cls: 'F', share: 0.13, hex: '#f6f4ff' },
  { cls: 'A', share: 0.09, hex: '#cfdaff' },
  { cls: 'B', share: 0.05, hex: '#b0c3ff' },
  { cls: 'O', share: 0.01, hex: '#9db4ff' },
]);

// (halved 2026-12-15, the owner: "I don't like how many stars and how cluttered it is ... the less dense B Curve is
// better", of both skies: made from the same seed, half as many at every brightness; sky.js keeps each level's head
// of Ultra's list, the brightest, so a level's sky is Ultra's with its faintest left out)
export const COUNT = Object.freeze({ ultra: 24000, high: 16000, mid: 8000, low: 4000 });
export const starCount = (level) => COUNT[level] ?? COUNT.high;

const DISC = 0.6; // the share of the stars that lie in the band's disc
const THICK = 0.11; // the disc's thickness, as a share of its radius
const LIGHT = 0.5; // the sky's exposure: a doubling is a stop on every star
const NEAREST = 0.04; // no star nearer than this (of the sky's radius): none is a second sun
const FAINTEST = 0.03; // a star dimmer than this from here is not in the sky: it would be a point drawn for nothing

// two unit vectors across the band's plane
const U = unit([BAND_AXIS[1], -BAND_AXIS[0], 0]);
const V = [BAND_AXIS[1] * U[2] - BAND_AXIS[2] * U[1], BAND_AXIS[2] * U[0] - BAND_AXIS[0] * U[2], BAND_AXIS[0] * U[1] - BAND_AXIS[1] * U[0]];

export function curveStars(n, { seed = 137, keep = n } = {}) {
  const rand = seeded(seed);
  const made = [];
  // (a made star too faint to see is passed over, so every one of the n is a light; the tries are bounded)
  for (let tries = 0; made.length < n && tries < n * 12; tries++) {
    let x;
    let y;
    let z;
    let dist;
    if (rand() < DISC) {
      // in the disc: anywhere round it, out to its edge, a little above or below its plane
      const a = rand() * Math.PI * 2;
      const r = Math.max(NEAREST, Math.sqrt(rand()));
      const h = (rand() + rand() + rand() - 1.5) * THICK;
      x = (U[0] * Math.cos(a) + V[0] * Math.sin(a)) * r + BAND_AXIS[0] * h;
      y = (U[1] * Math.cos(a) + V[1] * Math.sin(a)) * r + BAND_AXIS[1] * h;
      z = (U[2] * Math.cos(a) + V[2] * Math.sin(a)) * r + BAND_AXIS[2] * h;
      dist = Math.hypot(x, y, z);
    } else {
      // anywhere: an even way, in a ball
      const cz = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - cz * cz);
      dist = Math.max(NEAREST, Math.cbrt(rand()));
      x = s * Math.cos(a) * dist;
      y = cz * dist;
      z = s * Math.sin(a) * dist;
    }
    let pick = rand();
    let cls = CLASSES[0];
    for (const c of CLASSES) {
      cls = c;
      if ((pick -= c.share) < 0) break;
    }
    // (its size within its class: 0.7 to 1.3 of the usual)
    const stops = starStops(lumOf(cls.cls, 0.7 + 0.6 * rand()), dist, LIGHT);
    const seed = rand();
    if (starSeen(stops).bright < FAINTEST) continue;
    made.push({ dir: [x / dist, y / dist, z / dist], stops, tint: starTint(cls.hex), seed });
  }
  made.sort((a, b) => b.stops - a.stops);
  const count = Math.min(keep, made.length);
  const dirs = new Float32Array(count * 3);
  const stops = new Float32Array(count);
  const tints = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    dirs.set(made[i].dir, i * 3);
    stops[i] = made[i].stops;
    tints.set(made[i].tint, i * 3);
    seeds[i] = made[i].seed;
  }
  return { count, dirs, stops, tints, seeds };
}
