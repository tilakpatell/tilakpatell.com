// The Central Finite Curve's places, in the Curve's own frame: the Citadel
// at nought, its sun over it, and the ten worlds on a golden spiral round it,
// where the universe map's old pocket of the Curve laid them (layout.js's
// SECTORS.rickmorty, less its origin), so the Curve is the pocket it was, with
// the Citadel at its heart. The Curve's own numbers, not read off the map
// (whose worlds also turn on its clock: worldsNow.js), so the map's pocket can
// go. Pure numbers.
//
// CURVE_EDGE: the wall's radius (the pocket's edge)
// PLACES: [{ id, label, at: [x, y, z], r, reach, to, big?, swatch }] (swatch: its colour on the chart, the map's own)
// SUN: { at, r }
// OLD_POCKET: where the map's old pocket was, on the map's coordinates (its middle), for saves made in it
// placeById(id) → place | null; startOf(id) → place (the Citadel for anything unknown)
// inOldPocket(ship) → whether a point on the map's coordinates is inside the map's old pocket
// entryFrom(ship) → the place nearest where a ship came into the map's old pocket

import { MOONS } from '../universe/universes';

export const CURVE_EDGE = 6000;
export const OLD_POCKET = Object.freeze([0, 0, -66000]);
// each world's place round the Citadel: layout.js's spiral, 900 out and 510
// more each, a golden angle round from the last and 460 below or above the
// plane by turns (since 2026-12-16, when the worlds were drawn at their own
// sizes: universes.js's MOONS; places.test.js holds them to it while the map
// still lays them)
const AT = {
  gazorpazorp: [559.4, -460, 705],
  squanch: [-1392.4, 460, -222.4],
  birdworld: [1602.6, -460, -1057.4],
  gearworld: [-591.6, 460, 2356.9],
  pluto: [-1398.5, -460, -2586.1],
  snakeplanet: [3260, 460, 1129.2],
  nuptia: [-3634.7, -460, 1571.9],
  resort: [1826.7, 460, -4079.7],
  cronenberg: [1569.6, -460, 4726.2],
  purge: [-4795.3, 460, -2673],
};

// (a world's reach: how far round it counts as being at it, as the map's 1.4)
const REACH = 1.4;
const CITADEL = { id: 'citadel', label: 'The Citadel', at: [0, 0, 0], r: 60, reach: 60 * REACH, to: '/c-137/citadel', swatch: '#e8f3ef' };

export const PLACES = Object.freeze([
  CITADEL,
  ...MOONS.map((m) => ({ id: m.id, label: m.label, at: [...AT[m.id]], r: m.size, reach: m.size * REACH, to: m.to, big: Boolean(m.big), swatch: m.swatch })),
]);
export const SUN = Object.freeze({ at: [0, 1000, 0], r: 80 });

const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id) => BY_ID.get(id) ?? null;
// ship.step has already distinguished an impact from a gentle bump.
export function crashPlace(events) {
  const impact = events.find((event) => event.type === 'crash' && BY_ID.has(event.id));
  return impact ? placeById(impact.id) : null;
}
export const startOf = (id) => placeById(id) ?? CITADEL;

// whether a point on the map's coordinates is inside the map's old pocket
// (its wall, and a unit's give, as layout.js's sectorOf had it)
export const inOldPocket = (ship) => Boolean(ship) && Math.hypot(ship.x - OLD_POCKET[0], ship.y - OLD_POCKET[1], ship.z - OLD_POCKET[2]) <= CURVE_EDGE + 1;

// Where the Curve opens for a ship that came through into the map's old
// pocket (`ship`: where it came out, on the map's coordinates): the place
// nearest it there, the gun's world or the Citadel by the portal home.
// entryFrom(ship) → a place's id
export function entryFrom(ship) {
  if (!ship) return CITADEL.id;
  const x = ship.x - OLD_POCKET[0];
  const y = ship.y - OLD_POCKET[1];
  const z = ship.z - OLD_POCKET[2];
  let best = CITADEL;
  let gap = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(x - p.at[0], y - p.at[1], z - p.at[2]) - p.r;
    if (d < gap) {
      gap = d;
      best = p;
    }
  }
  return best.id;
}
