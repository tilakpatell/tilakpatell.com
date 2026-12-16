// A building's height and its mass: a podium to the street wall, a shaft set
// back above it, set back again at each sky lobby, as nested rectangles each
// with a top. The march reads `roofAt`; the far view reads `meanRoof`, which is
// the same mass averaged in closed form (proofs/Proofs/CityMass.lean).
import { normal, unit } from './hash.js';

export const GROUND_FLOOR = 5;
// A megatower steps back at a sky lobby about every eighty storeys.
export const LOBBY = 300;
// The most tiers a mass has: what a lot's slot in a district's table holds.
export const TIERS = 4;
// The tallest thing the rules will raise, in metres.
export const CEILING = 2000;

// A lot's building height: log-normal round the district's median, raised by
// the land's value, with a thin tail of the very tall (density falling as about
// h^-3.5). Whole storeys over a taller ground floor. `rise` scales a whole city.
export function heightOf(law, value, rise, ...lot) {
  let h = law.median * Math.exp(law.sigma * normal(...lot)) * (0.6 + 0.8 * value);
  if (law.tail > 0 && unit(...lot, 7) < law.tail * (0.5 + value)) h = Math.max(h, law.tall * (1 - unit(...lot, 8)) ** (-1 / 2.5));
  h = Math.min(CEILING, h * rise);
  const storeys = Math.max(1, Math.round((h - GROUND_FLOOR) / law.storey) + 1);
  return { storeys, height: GROUND_FLOOR + (storeys - 1) * law.storey };
}

// How many times its own least width a building may rise: 6 for most, up to 12
// for the slenderest. A taller one needs a wider lot, which is why the very
// tall stand on merged lots and whole blocks and never as needles.
export const slenderness = (...lot) => 6 + 6 * unit(...lot, 9) ** 2;

// The building a lot of `width` by `depth` metres carries: `heightOf`, held to
// what its footprint can stand and to the `ceiling` its place allows (Infinity
// where nothing holds it down).
export function buildingOn(law, value, rise, width, depth, ceiling, ...lot) {
  const free = heightOf(law, value, rise, ...lot), most = Math.min(ceiling, Math.min(width, depth) * slenderness(...lot));
  if (free.height <= most) return free;
  const storeys = Math.max(1, Math.floor((most - GROUND_FLOOR) / law.storey) + 1);
  return { storeys, height: GROUND_FLOOR + (storeys - 1) * law.storey };
}

// The mass on a lot of `width` by `depth` metres for a building of `height`
// facing a street `street` metres wide: tiers `{ inset, top }`, each inside the
// one before and higher.
export function massOf(width, depth, height, street, law, ...lot) {
  const least = Math.min(width, depth), tiers = [];
  const wall = Math.max(GROUND_FLOOR, Math.min(height, law.wall * street));
  let inset = Math.min(law.setback, least * 0.2);
  tiers.push({ inset, top: wall });
  let top = wall;
  while (top < height) {
    const room = least / 2 - inset;
    inset += Math.min(room * 0.45, Math.max(2, least * (0.08 + 0.1 * unit(...lot, 21, tiers.length))));
    top = Math.min(height, top + LOBBY * (0.8 + 0.4 * unit(...lot, 22, tiers.length)));
    if (tiers.length >= TIERS - 1) top = height;
    tiers.push({ inset, top });
  }
  return tiers;
}

// The roof's height over the ground at a point (x, y) of the lot.
export function roofAt(x, y, width, depth, tiers) {
  const e = Math.min(x, width - x, y, depth - y);
  let roof = 0;
  for (const t of tiers) { if (e < t.inset) break; roof = t.top; }
  return roof;
}

// The lot's mean roof height: each tier's footprint times what it adds.
export function meanRoof(width, depth, tiers) {
  let sum = 0, below = 0;
  for (const t of tiers) { sum += (width - 2 * t.inset) * (depth - 2 * t.inset) * (t.top - below); below = t.top; }
  return sum / (width * depth);
}
