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
        expect(r.kind).toBe(['maelstrom', 'rift'].includes(n.id) ? 'portal' : 'neighbourhood');
      }
    }
  });

  it('is the Expanse’s generated region everywhere else, forever', () => {
    expect(regionOf([40, 0, -77])).toEqual(generatedRegion([40, 0, -77]));
    expect(regionOf([1, 0, 0]).id).toMatch(/^R:/);
    expect(regionNote('E:40,-77')).toBe(`${generatedRegion([40, 0, -77]).name} · E:40,-77`);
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
