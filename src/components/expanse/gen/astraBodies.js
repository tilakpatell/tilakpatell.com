// A generated system's bodies are Astra's (the owner, 2026-12-15: "replace tilakpatells logic for astra for world
// generation completely"): the map draws, at a generated system, the planets and moons of the Astra system its id
// opens (lib/space/world.js's addressOf, through oldIds.js), so the planet on the map is the world a pilot flies to
// and lands on, in kind, size, name, rings and moons. Where the map lays them stays the site's until the real-scale
// step (docs/superpowers/plans/2026-12-15-the-expanse-is-astras.md): the system's place, the old law's slots its
// claim and its station are measured by, and the orbits laid by the law (systems.js) round a star of the site's size.
//
// A body's size on the map is the map's law inside a system (lib/space/milkyway.js's POWER) from a smaller anchor,
// since the old law lays its systems tighter than the real-scale one will: a world of Earth's size is EARTH_AT, and
// a moon is held to MOON_MOST of its planet's drawn radius so it goes round outside it.
//
// EARTH_AT, MOON_MOST, MOON_LEAST
// typeOf(world) → the map's type for an Astra planet ('rock', 'ice', 'gas', 'ringed', 'lava', 'ocean', 'desert', 'forest')
// radiusOf(world) → its radius on the map; moonRadiusOf(moon) → a moon's, by its own planet's
// moonTypeOf(moon) → 'icy' | 'rocky'
// astraMoonsOf(planetAddress) → an Astra planet's moons as the map's bodies (as astraPlanets gives them)
// astraPlanets(systemId) → the Astra system's planets as the map's bodies, nearest first:
//   [{ astra, name, type, radius, rings, moons: [{ astra, name, type, radius }] }], or null (no Astra system there)

import { lookup } from '../../../astra/expedition.js';
import { addressOf, familyOf, landsOn } from '../../../lib/space/world.js';
import { POWER } from '../../../lib/space/milkyway.js';

export const EARTH_AT = 16;
export const MOON_MOST = 0.25;
export const MOON_LEAST = 3;
const EARTH_KM = 6371;

const lawRadius = (km) => EARTH_AT * (km / EARTH_KM) ** POWER;

export function typeOf(o) {
  const family = familyOf(o);
  // (a world Astra gives no ground, a giant or a greenhouse world under its cloud deck, is one the map never lands
  // on: a giant's type, so what is seen from the map is what the dive finds)
  if (family === 'gas' || !landsOn(o)) return o.rings ? 'ringed' : 'gas';
  return family === 'rock' || family === 'ice' || family === 'lava' || family === 'ocean' || family === 'desert' || family === 'forest' ? family : 'rock';
}
export const radiusOf = (o) => lawRadius(o.r);
export const moonRadiusOf = (m) => Math.max(MOON_LEAST, Math.min(lawRadius(m.r), MOON_MOST * lawRadius(m.primary?.r ?? m.r)));
export const moonTypeOf = (m) => (m.k === 6 ? 'icy' : 'rocky');

const moonsOfPlanet = (p) => (p.moons ?? []).map((m) => ({ astra: m.id, name: m.name, type: moonTypeOf(m), radius: moonRadiusOf(m) }));
export const astraMoonsOf = (address) => {
  const p = lookup(address);
  return p ? moonsOfPlanet(p) : [];
};

export function astraPlanets(systemId) {
  const address = addressOf(String(systemId));
  if (!address) return null;
  const system = lookup(address);
  if (!system || !Array.isArray(system.planets)) return null;
  return system.planets.map((p) => ({
    astra: p.id,
    name: p.name,
    type: typeOf(p),
    radius: radiusOf(p),
    rings: !!p.rings,
    moons: moonsOfPlanet(p),
  }));
}
