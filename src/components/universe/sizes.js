// Every kind of thing on the universe map against one ruler, `MAP_METRE` (src/data/hulls.js: a metre in map units,
// what the ships and the people on foot are sized by), read from where each size is set. The size audit of
// 2026-12-16 (docs/superpowers/evidence/real-galaxy/2026-12-16-size-audit.md) as code: the owner's "sizing needs a fix
// overall for all thigns in the universe", under his rule of one true scale. A row's `real` is null where the thing
// is made up (a home station, a fandom world).
//
// A nebula's extent, and any distance between systems, is not a size: it is scaled by the law that compresses the
// space between systems (agreed with the deep-space lane, 2026-12-16): a true distance × (the map's spacing between
// neighbouring systems ÷ the true spacing near the Sun, NEIGHBOUR_LY).
//
//   SIZES → [{ id, thing, u, real (m) | null, source }]: lengths and diameters
//   metresOf(u) → map units as metres by MAP_METRE
//   shortBy(row) → how many times smaller than real it is drawn (1 is true), or null where it is made up
//   NEIGHBOUR_LY → light-years between neighbouring stars near the Sun, about (the true spacing the law maps from)
//   neighbourSpacing() → map units between neighbouring generated systems: the mean nearest-neighbour distance over
//     five sectors of the generator (made once, then kept)
//   betweenSystems(lightYears) → a true distance between systems in map units, by that law

import { MAP_METRE, mapLength } from '../../data/hulls.js';
import { EARTH_R, EARTH_ORBIT, bodyRadius, starRadius, U } from '../../lib/space/milkyway.js';
import { MOONS, UNIVERSES } from './universes.js';
import { WONDERS } from './deep.js';
import { MOON } from './layout.js';
import { ROCK_SCALE } from './scale.js';
import { UNIVERSE, fullSector } from '../expanse/shared/gen.js';

const PC = 3.0857e16; // m
const KM = 1000;
const wonder = (id) => WONDERS.find((w) => w.id === id);
const fandoms = UNIVERSES.filter((u) => u.kind === 'fandom' && u.id !== 'starwars');
const cores = UNIVERSES.filter((u) => u.kind === 'core');

export const SIZES = Object.freeze(
  [
    { id: 'person', thing: 'a person on foot', u: 1.8 * MAP_METRE, real: 1.8, source: 'universe/foot.js METRE = MAP_METRE' },
    { id: 'xwing', thing: 'X-wing', u: mapLength('xwing'), real: 13.4, source: 'data/hulls.js' },
    { id: 'falcon', thing: 'Millennium Falcon', u: mapLength('falcon'), real: 34.75, source: 'data/hulls.js' },
    { id: 'destroyer', thing: 'Imperial Star Destroyer', u: mapLength('destroyer'), real: 1600, source: 'data/hulls.js' },
    { id: 'station', thing: 'a home station, across', u: 2 * Math.max(...cores.map((u) => u.size)), real: null, source: 'universe/universes.js CORE × STATION' },
    { id: 'rock', thing: 'a home belt rock, middling', u: 0.27 * ROCK_SCALE, real: null, source: 'universe/scale.js ROCK_SCALE × 0.27' },
    { id: 'rmmoon', thing: 'a Rick and Morty world (Gazorpazorp), across', u: 2 * MOONS.find((m) => m.id === 'gazorpazorp').size, real: null, source: 'universe/universes.js MOONS, bodyRadius of its Astra radius' },
    { id: 'moon', thing: 'the Moon, across', u: 2 * MOON.r, real: 3474.8 * KM, source: 'universe/layout.js MOON, bodyRadius(0.2727)' },
    { id: 'earth', thing: 'Earth, across', u: 2 * EARTH_R, real: 12742 * KM, source: 'lib/space/milkyway.js EARTH_R' },
    { id: 'fandom', thing: 'a fandom world, across (the largest)', u: 2 * Math.max(...fandoms.map((u) => u.size)), real: null, source: 'universe/universes.js FANDOMS × WORLD_SCALE' },
    { id: 'genearth', thing: 'a generated Earth-sized planet, across', u: 2 * 26, real: 12742 * KM, source: 'expanse/gen/astraSystems.js, 26 · r^0.6' },
    { id: 'sun', thing: 'the Sun, across', u: 2 * starRadius(1), real: 1391400 * KM, source: 'lib/space/milkyway.js starRadius(1)' },
    { id: 'gensun', thing: 'a generated Sun-like star, across', u: 2 * 165, real: 1391400 * KM, source: 'expanse/gen/astraSystems.js light(), 165 · (r / R☉)^0.6' },
    { id: 'volt', thing: 'a deep-space star (Volt), across', u: 2 * wonder('volt').r, real: null, source: 'universe/deep.js, after STAR_SCALE' },
  ].map(Object.freeze),
);

export const metresOf = (u) => u / MAP_METRE;
export const shortBy = (row) => (row.real ? row.real / metresOf(row.u) : null);

export const NEIGHBOUR_LY = 5;
const SAMPLE = [[1, 0], [0, 1], [2, 2], [-3, 1], [5, -4]];
let spacing = null;
export function neighbourSpacing() {
  if (spacing !== null) return spacing;
  let sum = 0;
  let n = 0;
  for (const [sx, sz] of SAMPLE) {
    const at = fullSector(UNIVERSE, sx, 0, sz, { things: false }).systems.map((s) => s.at);
    for (let i = 0; i < at.length; i++) {
      let best = Infinity;
      for (let j = 0; j < at.length; j++) if (j !== i) best = Math.min(best, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]));
      sum += best;
      n++;
    }
  }
  spacing = sum / n;
  return spacing;
}
export const betweenSystems = (lightYears) => (lightYears / NEIGHBOUR_LY) * neighbourSpacing();

// (what the stars' own ruler, U, makes of a metre, for the audit's seam: 41.7 million apart)
export const RULERS_APART = (PC * MAP_METRE) / U;
// (Earth's orbit on the law, for the audit's row of distances)
export const EARTH_ORBIT_U = EARTH_ORBIT;
export { bodyRadius };
