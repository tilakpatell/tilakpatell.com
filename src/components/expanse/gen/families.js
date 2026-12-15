// Put a named destination into the last orbit of a real system. Build its
// neighbours with the same streams as the rest of the Expanse. The public
// map owns the sun, the named planet and their solids. Only the remaining
// planets and moons pass to the Expanse's drawing, survey and flight.
import { ASTRA_WORLDS } from '../../../lib/space/astraWorlds.js';
import { FAMILIES, FAMILY_REACH } from '../../../lib/space/families';
import { WONDERS, systemOf } from '../../universe/shared/space';
import { UNIVERSE, hash64 } from './seed';
import { addBodies, archOrbits, LAW, planetsOf } from './systems';
import { revsFor } from './orbits';
import { extentOf } from './extent';
import { companionsOf } from './companions';

const BY_SECTOR = new Map();
for (const f of FAMILIES) {
  if (!BY_SECTOR.has(f.sector)) BY_SECTOR.set(f.sector, []);
  BY_SECTOR.get(f.sector).push(f);
}

// The close-in orbiters of Ember and Halcyon, and the Twins' second sun,
// keep the paths saved visits already know. The shared seeds were selected
// with these clearances. A pocket draws its own bodies and fits them to
// the same safe zone without changing their sizes, phases or moon orbits.
const INNER = { ember: 770, halcyon: 715, twins: 438 };
// Keep every planet's whole envelope apart, including rings and moons.
// Divide the remaining room in proportion to this seed's original gaps.
function fit(kept, inner) {
  let room = FAMILY_REACH - 1 - inner;
  let total = 0;
  let previous = inner;
  const gaps = kept.map((p) => {
    const size = extentOf(p);
    const gap = Math.max(LAW.clear, p.orbit - size - previous);
    previous = p.orbit + size;
    room -= 2 * size + LAW.clear;
    total += gap;
    return gap;
  });
  if (room < 0) return false;
  let edge = inner;
  for (const [i, p] of kept.entries()) {
    const size = extentOf(p);
    const orbit = edge + LAW.clear + size + room * gaps[i] / total;
    const [x, , z] = p.centre;
    const k = orbit / p.orbit;
    p.at = [x + (p.at[0] - x) * k, p.at[1], z + (p.at[2] - z) * k];
    p.orbit = orbit;
    p.revs = revsFor(orbit);
    edge = orbit + size;
  }
  return true;
}

const built = new Map();
function makeFamily(universe, f) {
  const anchor = WONDERS.find((w) => w.id === f.sun);
  const custom = f.world ? systemOf(f.world) : null; // (a family whose named world has left it: Halcyon's, lib/space/families.js)
  const star = { size: anchor.r, color: anchor.color, class: f.spectral };
  const at = [...anchor.at];
  const name = anchor.name;
  const culture = 'core';
  const base = { id: f.id, i: f.i, name, at, host: f.sun, designation: name, culture, star, faction: { id: 'independent', name: 'Independent' }, hazard: null, traffic: 0.58 };
  for (let attempt = 0; attempt <= 128; attempt++) {
    const seed = attempt === 128 ? hash64(UNIVERSE, 'family', f.sun, f.salt) : hash64(universe, 'family', f.sun, f.salt + attempt);
    // (with Astra's worlds on, as many as the family is generated as: Astra's planets, wrapped round as world.js wraps an old id's)
    const raw = planetsOf(f.id, seed, at, star, culture, ASTRA_WORLDS ? { astra: true, count: f.count } : undefined);
    if (raw.length !== f.count) continue;
    const candidate = addBodies({ systems: [{ ...base, seed, planets: raw }] }).systems[0];
    const worlds = candidate.planets;
    if (companionsOf(candidate).length) continue;
    const kept = worlds.slice(0, -1);
    if (universe !== UNIVERSE && attempt < 128 && !fit(kept, INNER[f.sun] ?? 300)) continue;
    if (kept[0].orbit - extentOf(kept[0]) < (INNER[f.sun] ?? 300)) continue;
    const reach = Math.max(...kept.map((p) => p.orbit + extentOf(p)));
    if (reach > FAMILY_REACH) continue;
    // Use the planet's public id and authored orbit in place of the
    // generated body. Never issue a second landing id for the same place.
    const replacement = custom ? { id: f.world, slot: worlds.at(-1).id, orbit: custom.ring.r, at: custom.at } : null;
    const planets = archOrbits(kept.map((p, j) => ({ ...p, name: `${name} ${f.slots[j].number}` })));
    return { ...candidate, planets, replacement, reach, claim: reach };
  }
  throw new Error(`No safe orbits for ${f.sun}`);
}

export function appendFamilies(sector, universe) {
  const families = BY_SECTOR.get(sector.id);
  if (!families) return;
  for (const f of families) {
    const key = `${universe}:${f.id}`;
    if (!built.has(key)) {
      if (built.size >= 48) built.delete(built.keys().next().value);
      built.set(key, makeFamily(universe, f));
    }
    sector.systems.push(built.get(key));
  }
}
