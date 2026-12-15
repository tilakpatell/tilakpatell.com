// An Astra system as the universe map draws it (docs/superpowers/plans/2026-12-15-the-expanse-is-astras.md, step
// B2.2): where it stands on the map, and its star, planets and moons sized and spaced on the map's one law inside a
// system (./milkyway.js: a radius and an orbit each on POWER from Earth's), each body by its Astra address, so the
// planet drawn is the world `worldOf` opens (./world.js) and a pilot lands on. Nothing is sized by hand and nothing
// comes from the site's own seed.
//
// Needs Astra's catalogue loaded (src/astra/catalog.js's `catalogs`). The Sun's place on the map is handed in.
//
// SUN_KM, EARTH_KM
// astraSystem(address, sunAt) → { id, name, kind, galaxy, at, pc, star: { r, temp, spec, ms }, planets: [{ id, name,
//   k, kind, r, orbit, period, e, moons: [{ id, name, k, kind, r, orbit, period }] }], reach } | null (no system there)

import { AU, PC } from '../../astra/catalog.js';
import { ensureSystem, lookup } from '../../astra/expedition.js';
import { bodyRadius, mapOf, moonOrbitOf, orbitOf, plateOfAstra, starRadius } from './milkyway.js';

export const SUN_KM = 695700;
export const EARTH_KM = 6371;

const moonOf = (m, planet, planetR) => ({
  id: m.id,
  name: m.name,
  k: m.k,
  kind: m.kind,
  r: bodyRadius(m.r / EARTH_KM),
  // (its orbit in its planet's radii, as Astra has them: AU of axis over the planet's own kilometres)
  orbit: moonOrbitOf(planetR, (m.axis * AU) / planet.r),
  period: m.period,
});

export function astraSystem(address, sunAt = [0, 0, 0]) {
  let o = lookup(address);
  if (o && !o.planets && o.star) o = o.star; // (a planet or a moon's address: its system)
  o = o && ensureSystem(o);
  if (!o || o.k !== 7 || !Array.isArray(o.planets) || !o.pos) return null;
  const pc = plateOfAstra([o.pos.x, o.pos.y, o.pos.z], PC);
  const planets = o.planets.map((p) => {
    const r = bodyRadius(p.r / EARTH_KM);
    return { id: p.id, name: p.name, k: p.k, kind: p.kind, r, orbit: orbitOf(p.axis), period: p.period, e: p.e ?? 0, moons: (p.moons ?? []).map((m) => moonOf(m, p, r)) };
  });
  const last = planets.at(-1);
  return {
    id: o.id,
    name: o.name,
    kind: o.kind,
    galaxy: o.galaxy?.id ?? 'mw',
    pc,
    at: mapOf(pc, sunAt),
    star: { r: starRadius(o.r / SUN_KM), temp: o.temp, spec: o.spec, ms: o.ms ?? o.stellarMass },
    planets,
    reach: last ? last.orbit + last.r + Math.max(0, ...last.moons.map((m) => m.orbit + m.r)) : starRadius(o.r / SUN_KM),
  };
}
