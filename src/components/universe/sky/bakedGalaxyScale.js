// The baked galaxies at their real size, apart by the one distance law, turning (pure). The owner, 17 December:
// galaxies are travelable, so "scaled right", with the systems inside them from the simulation; time may run "a
// bit" faster than real, and nothing else is changed to look right.
//
// A galaxy's extent is a distance, not a body (docs/health/SCALE.md): it holds systems, so it is drawn by the law
// that spaces the systems inside it, `betweenSystems` (../sizes.js). By that law a disc of 37,000 light-years is
// as many systems across as a real one, and the systems the generator places inside it sit as far apart as real
// stars do. The galaxies are spaced by the same law, as far apart as real neighbours.
//
//   REFERENCE → { [type]: { name, majorArcmin, mpc, mly, source } }: the real galaxy each baked type is sized by
//   radiusLy({ majorArcmin, mly }) → its disc's radius in light-years, as src/astra/catalog.js sizes a catalogued
//     galaxy (its distance times the tangent of half its major axis)
//   galaxyRadiusLy(type, seed) → a member's radius: its reference's, spread 0.6 to 1.4 times by its seed (real discs
//     of a type span about that)
//   APART_LY, CELL_LY → light-years between neighbouring galaxies, and the cell that spaces them so (two cells in
//     five hold a galaxy: galaxies.js)
//   toMap(ly, law = betweenSystems) → map units
//   TIME_LAPSE → years a second while a galaxy is watched from outside
//   lapse(over) → years a second at `over` (distance over the galaxy's radius): TIME_LAPSE from four radii out,
//     easing to none inside one and a half, so the systems a pilot flies among keep their places
//   unitYears(radiusLy) → the simulation's unit of time for a galaxy that size (its radius over 220 km/s)
//   advanceTurn(angle, seconds, { over, omega, radiusLy }) → the pattern's angle after `seconds` of play: the
//     simulation's pattern speed (`omega`, radians a unit of time), at the lapse of where the eye is

import { betweenSystems } from '../sizes.js';

const ARCMIN = Math.PI / 180 / 60;
// The major axis is the site's own catalogue's (OpenNGC, public/astra/explorer/assets/galaxies.bin: the rows NGC 5194,
// NGC 1300, NGC 4594 and NGC 4486). The distance is a measured one, from the paper named: this close a redshift is a
// poor ruler (it put NGC 1300 at 73 million light-years), and the catalogue's own `near` distances (src/astra/catalog.js)
// differ (M51 23, M104 29, M87 55 Mly).
const MLY_PER_MPC = 3.26156;
const ref = (name, majorArcmin, mpc, source) => Object.freeze({ name, majorArcmin, mpc, mly: mpc * MLY_PER_MPC, source });
export const REFERENCE = Object.freeze({
  spiral: ref('M51', 13.71, 8.58, 'McQuinn et al. 2016, ApJ 826, 21 (tip of the red giant branch)'),
  barred: ref('NGC 1300', 5.96, 18.99, 'Anand et al. 2021, MNRAS 501, 3621 (adopted; numerical action, ±2.85 Mpc)'),
  lenticular: ref('M104', 8.45, 9.55, 'McQuinn et al. 2016, AJ 152, 144 (tip of the red giant branch)'),
  elliptical: ref('M87', 7.11, 16.8, 'Event Horizon Telescope 2019, ApJL 875, L6 (TRGB and SBF combined)'),
});

export const radiusLy = ({ majorArcmin, mly }) => mly * 1e6 * Math.tan((majorArcmin * ARCMIN) / 2);

export function galaxyRadiusLy(type, seed = 0.5) {
  const ref = REFERENCE[type];
  if (!ref) throw new Error(`no reference galaxy for ${type}`);
  return radiusLy(ref) * (0.6 + 0.8 * Math.min(Math.max(seed, 0), 1));
}

// The Milky Way and Andromeda, 2.5 million light-years apart: neighbours in a group, the commonest place for a
// large galaxy. With two cells in five holding one, the mean neighbour is (5/2)^(1/3) cells off.
export const APART_LY = 2.5e6;
export const CELL_LY = APART_LY / Math.cbrt(5 / 2);

export const toMap = (ly, law = betweenSystems) => law(ly);

export const TIME_LAPSE = 1e5;
export function lapse(over) {
  const s = Math.min(Math.max((over - 1.5) / 2.5, 0), 1);
  return TIME_LAPSE * s * s * (3 - 2 * s);
}

// 220 km/s as a fraction of light's speed: a unit of the simulation's time is the radius crossed at that speed
const V0 = 220 / 299792.458;
export const unitYears = (radius) => radius / V0;

export function advanceTurn(angle, seconds, { over, omega, radiusLy: radius }) {
  return angle + (omega * lapse(over) * seconds) / unitYears(radius);
}
