// What hangs in a generated world's sky besides its sun (./skyLook.js): read
// from the generator by the world's own id, as ./star.js reads its star. Over
// a planet, its own moons, each in its own look's colour (lib/space/planetLook.js's
// swatch, the one the universe draws it in) and as big as it is for how far
// out it goes round. Over a moon, its planet, big and high, and the moons it
// goes round with. Where they stand in the sky is the sky's own seeded places
// (skyLook.js's skyOf); a rogue world and the authored planets have none of this.
//
//   moonsSeen(spec) → [{ colour: '#rrggbb', size (its angular radius, radians), planet? }] | null
//     (null: nothing known, so the sky keeps its seeded moons; [] a planet with none)
//   MOONS_SEEN = { most, least, moon, planet }: how many, the least any is, the most a moon is, and a planet's bounds

import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { parseSpaceId } from '../../../lib/space/address.js';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook';
import { canonicalId } from '../../../lib/land/flight/expanse';

export const MOONS_SEEN = Object.freeze({ most: 3, least: 0.012, moon: 0.09, planet: [0.06, 0.4] });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// (how big a ball of radius r looks from d off its middle)
const angular = (r, d) => Math.asin(clamp(r / Math.max(d, r * 1.05), 0, 1));
const moonOf = (r, d) => clamp(angular(r, d), MOONS_SEEN.least, MOONS_SEEN.moon);

export function moonsSeen(spec) {
  const canon = canonicalId(spec?.id);
  const a = canon && parseSpaceId(canon);
  if (!a || a.planet === undefined) return null;
  const planetId = a.moon === undefined ? canon : canon.slice(0, canon.lastIndexOf(':'));
  const planet = placeOf(UNIVERSE, planetId)?.row;
  if (!planet) return null;
  const moons = planet.moonList ?? [];
  const swatchOf = (m) => planetLook(moonRowOf(m, planet)).swatch;
  if (a.moon === undefined) return moons.slice(0, MOONS_SEEN.most).map((m) => ({ colour: swatchOf(m), size: moonOf(m.radius, m.orbit) }));
  const self = moons[a.moon];
  if (!self) return null;
  const [lo, hi] = MOONS_SEEN.planet;
  const up = { colour: planetLook(planetRowOf(planet)).swatch, size: clamp(angular(planet.radius, self.orbit), lo, hi), planet: true };
  // (its siblings: as far off as their two orbits, square to each other, on the average)
  const others = moons.filter((m) => m !== self).slice(0, MOONS_SEEN.most - 1).map((m) => ({ colour: swatchOf(m), size: moonOf(m.radius, Math.hypot(m.orbit, self.orbit)) }));
  return [up, ...others];
}
