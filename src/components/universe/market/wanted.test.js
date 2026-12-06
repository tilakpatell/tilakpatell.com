import { describe, expect, it } from 'vitest';
import '../regionOf';
import { AREAS, areaOf } from './areas';
import { GOODS } from './goods';
import { PRICE } from './prices';
import { STATION_TYPES } from './stations';
import { WANTED, keptWants, nearestWant, nearestWants, wantedOf, wantsKey, wantsNear } from './wanted';

describe('where a good is wanted', () => {
  it('says every area that wants it at PRICE.want, and every kind of station that needs it at PRICE.need', () => {
    expect(wantedOf('iron')).toEqual({
      areas: [{ id: 'forge', name: 'Dyson forge', mul: PRICE.want }],
      types: [{ type: 'industry', name: 'Industry', mul: PRICE.need }],
    });
    for (const id of Object.keys(GOODS)) {
      const w = wantedOf(id);
      expect(w.areas.map((a) => a.id)).toEqual(Object.keys(AREAS).filter((a) => AREAS[a].wants.includes(id)));
      expect(w.types.map((t) => t.type)).toEqual(Object.keys(STATION_TYPES).filter((t) => STATION_TYPES[t].needs.includes(id)));
    }
    expect(wantedOf('nothing')).toEqual({ areas: [], types: [] });
  });

  // (a hand-built map: the forge a column at x = 5, the Rime at z = -3, the rest the Quiet)
  const grid = ([x, , z]) => (x === 5 ? { id: 'forge', name: 'Dyson forge' } : z === -3 ? { id: 'ice', name: 'The Rime' } : { id: 'deep', name: 'The Quiet' });

  it('finds the nearest sector whose area wants it, ring by ring', () => {
    expect(nearestWant('iron', { sector: [0, 2, 0] }, { areaAt: grid })).toMatchObject({ id: 'forge', d: 5, sector: [5, 2, expect.any(Number)] });
    expect(nearestWant('iron', { sector: [5, 0, 9] }, { areaAt: grid })).toEqual({ id: 'forge', name: 'Dyson forge', sector: [5, 0, 9], d: 0 });
    expect(nearestWant('food', { sector: [1, 0, 1] }, { areaAt: grid })).toMatchObject({ id: 'ice', d: 4 });
  });

  it('looks no further than its reach, and not at all from a pocket or for a good nobody wants', () => {
    expect(nearestWant('iron', { sector: [0, 0, 0] }, { areaAt: grid, reach: 4 })).toBe(null);
    expect(nearestWant('iron', { sector: [0, 0, 0], pocket: 'starwars' }, { areaAt: grid })).toBe(null);
    expect(nearestWant('kyber', { sector: [0, 0, 0] }, { areaAt: grid })).toBe(null);
    expect(nearestWant('iron', null, { areaAt: grid })).toBe(null);
  });

  it('finds a forge for iron in the real Expanse, within its reach, and it is a forge', () => {
    const w = nearestWant('iron', { sector: [0, 0, 0] });
    expect(w).not.toBe(null);
    expect(w.d).toBeLessThanOrEqual(WANTED.reach);
    expect(areaOf(w.sector).id).toBe('forge');
    // (none nearer: every sector inside its ring is something else)
    for (let x = -(w.d - 1); x < w.d; x++) for (let z = -(w.d - 1); z < w.d; z++) expect(areaOf([x, 0, z]).id).not.toBe('forge');
  });

  it('names nothing outside a pocket universe for a good held in one, whatever the good', () => {
    const inside = { sector: [3, 0, 2], pocket: 'starwars' };
    expect(nearestWants(inside)).toEqual({});
    expect(nearestWants({ sector: [0, 0, 0], pocket: 'curve' }, { areaAt: grid })).toEqual({});
    for (const g of Object.keys(GOODS)) expect(nearestWant(g, inside)).toBe(null);
    expect(wantsKey(inside)).toBe(null);
    expect(wantsNear(inside)).toBe(null);
  });

  it('finds every wanted good in one look out, each as its own look would', () => {
    const from = { sector: [0, 0, 0] };
    const all = nearestWants(from, { areaAt: grid });
    for (const g of ['iron', 'titanium', 'food', 'machinery']) expect(all[g]).toEqual(nearestWant(g, from, { areaAt: grid }));
    expect(Object.keys(all).sort()).toEqual(['food', 'iron', 'machinery', 'titanium', 'exotic'].sort());
  });

  it('works a sector out once and keeps it, never in a peek', () => {
    const from = { sector: [7, 0, -4] };
    expect(keptWants(from)).toBe(null);
    const a = wantsNear(from);
    expect(keptWants(from)).toBe(a);
    expect(wantsNear({ sector: [7.2, 0, -3.8] })).toBe(a);
  });
});
