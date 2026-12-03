import { describe, expect, it } from 'vitest';
import { areaOf, regionNote, regionOf } from './regionOf';
import { NEIGHBOURHOODS, memberAt } from './neighbourhoods';
import { sectorAt } from '../../lib/space/address';
import { generatedRegion } from '../../lib/space/regions';
import { AREAS } from './market/areas';

describe('regionOf', () => {
  it('puts the Core at sector 0, 0, 0, safe and plain', () => {
    expect(regionOf([0, 0, 0])).toMatchObject({ id: 'core', kind: 'core', danger: 0, richness: 0 });
    expect(regionOf(null).id).toBe('core');
    expect(regionNote('E:0,0')).toBeNull();
  });

  it('names a neighbourhood’s sectors for it, the two portals’ as portals', () => {
    for (const n of NEIGHBOURHOODS) {
      for (const id of [...Object.keys(n.members), ...Object.keys(n.landmarks)]) {
        const r = regionOf(sectorAt(...memberAt(id)));
        expect(r.id, id).toBe(n.id);
        expect(r.name).toBe(n.name);
        expect(regionNote(`E:${sectorAt(...memberAt(id))[0]},${sectorAt(...memberAt(id))[2]}`), id).toMatch(new RegExp(`^${n.name} · E:`));
        expect(r.kind).toBe(['maelstrom', 'rift'].includes(n.id) ? 'portal' : 'neighbourhood');
      }
    }
  });

  it('is the Expanse’s generated region everywhere else, forever, a sector said by its number: it has no name', () => {
    expect(regionOf([40, 0, -77])).toEqual(generatedRegion([40, 0, -77]));
    expect(regionOf([1, 0, 0]).id).toMatch(/^R:/);
    expect(regionOf([40, 0, -77]).name).toBeUndefined();
    expect(regionNote('E:40,-77')).toBe('Sector 40, 0, −77');
    expect(regionNote('E:40,-77,3')).toBe('Sector 40, 3, −77');
    expect(regionNote('nowhere')).toBeNull();
  });

  it('is handed to the market: every region is an area it knows, with its danger and richness', () => {
    for (const s of [[0, 0, 0], [40, 0, -77], [-9, 1, 12], sectorAt(...memberAt('marvel')), sectorAt(...memberAt('starwars'))]) {
      const r = regionOf(s);
      const a = areaOf(s);
      expect(Object.hasOwn(AREAS, a.id), JSON.stringify(s)).toBe(true);
      expect(a.id).toBe(Object.hasOwn(AREAS, r.id) ? r.id : r.kind);
      if (a.id !== 'core') expect(a.danger).toBeCloseTo(r.danger, 9);
    }
  });
});
