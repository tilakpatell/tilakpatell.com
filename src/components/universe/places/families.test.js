import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../../lib/space/families';
import { sectorAt } from '../../../lib/space/address';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { destinationById, parkFor } from '../nav';
import { byId, UNIVERSES } from '../universes';
import { lookupOf } from './resolve';
import { placesAround } from './around';

describe('a named world and its neighbours on the map', () => {
  it('preserves every custom destination, its routes and one visible sun per system', () => {
    // (every fandom's world but Earth, the travel world, which is home and in no generated system)
    const worlds = UNIVERSES.filter((u) => u.kind === 'fandom' && !u.portal && u.id !== 'travel');
    expect(FAMILIES.map((f) => f.world).filter(Boolean).sort()).toEqual(worlds.map((u) => u.id).sort());
    const sectors = new Map();
    const look = lookupOf({ sectors, build: false, t: 37 });
    for (const f of FAMILIES) {
      const sun = destinationById(f.sun);
      if (!sectors.has(f.sector)) sectors.set(f.sector, fullSector(UNIVERSE, ...sectorAt(...sun.at), { things: false }));
      const near = placesAround([sectors.get(f.sector)], sun.at, 37, { far: 3500 });
      expect(near.some((n) => n.id === f.id)).toBe(false);
      if (f.world) expect(destinationById(f.world).name).toBe(byId(f.world).world);
      for (const slot of f.slots.slice(0, -1)) {
        const planet = destinationById(slot.id.toLowerCase(), look);
        expect(planet.name).toBe(`${sun.name} ${slot.number}`);
        expect(near.find((n) => n.id === slot.id)?.at, slot.id).toEqual(planet.at);
        expect(planet.src.system.host).toBe(f.sun);
        expect(parkFor(slot.id, sun.at, look)).toBeTruthy();
        for (const m of planet.src.row.moonList) {
          expect(destinationById(m.id, look)?.src.planet.id).toBe(slot.id);
        }
      }
    }
  });
});
