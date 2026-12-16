// The Sun, Moon and planets use the same live positions for the chart,
// flight, collisions and eclipses. Earth already has a solid and a page. The
// main belt's four largest bodies (solarSystem.js's SOLAR_MINOR) are solids too.
import { SUN } from './layout';
import { SOLAR_RINGS } from './solarMaps';
import { SOLAR_BODIES, SOLAR_MINOR } from './solarSystem';

const star = { ...SUN, id: 'sun', name: 'Sun', color: '#ffcf6a' };
export const SOLAR_SOLIDS = [star, ...SOLAR_BODIES, ...SOLAR_MINOR].map(({ id, name, at, r, color }) => {
  // Half the height of the 34° chase lens, with room on a portrait tablet.
  // Measure Saturn to the outside of its rings, as solarRings.js draws them.
  const ring = SOLAR_RINGS[id];
  const radius = ring ? r * ring.outer / ring.planet : r;
  return { id, name, at, r, color, solar: true, deep: true, reach: r * 1.4, park: 6.5 * radius };
});
