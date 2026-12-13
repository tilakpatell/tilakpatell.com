import { describe, expect, it } from 'vitest';
import '../regionOf';
import { AREAS, areaOf } from './areas';
import { GOODS } from './goods';
import { PRICE } from './prices';
import { STATION_TYPES } from './stations';
import { WANTED, bestKnown, keptWants, nearestWant, nearestWants, paysMore, wantedOf, wantsKey, wantsNear } from './wanted';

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

describe('the nearest station you know that pays more', () => {
  // (from the rules: a kind that needs iron, one that neither needs nor makes it, one that makes it; an area
  // that wants it, one that neither wants it nor is its home)
  const kind = (f) => Object.keys(STATION_TYPES).find((t) => f(STATION_TYPES[t]));
  const area = (f) => Object.keys(AREAS).find((a) => f(AREAS[a]));
  const needs = kind((t) => t.needs.includes('iron'));
  const plain = kind((t) => !t.needs.includes('iron') && !t.makes.includes('iron'));
  const makes = kind((t) => t.makes.includes('iron'));
  const wants = area((a) => a.wants.includes('iron'));
  const still = area((a) => !a.wants.includes('iron') && !a.specialties.includes('iron'));
  const at = (stationId, type, areaId, sector, pocket = null) => ({ stationId, label: stationId, type, area: { id: areaId }, sector, pocket });
  const from = { sector: [0, 0, 0], pocket: null };

  it('pays more by the kind’s need times the area’s want, as prices.js does, and never more where it’s made or at home', () => {
    expect(paysMore('iron', at('a', needs, still, [0, 0, 0]))).toBe(PRICE.need);
    expect(paysMore('iron', at('a', plain, wants, [0, 0, 0]))).toBe(PRICE.want);
    expect(paysMore('iron', at('a', needs, wants, [0, 0, 0]))).toBeCloseTo(PRICE.need * PRICE.want);
    expect(paysMore('iron', at('a', plain, still, [0, 0, 0]))).toBe(1);
    if (makes) expect(paysMore('iron', at('a', makes, still, [0, 0, 0]))).toBe(PRICE.make);
    expect(paysMore('nothing', at('a', needs, wants, [0, 0, 0]))).toBe(1);
    expect(paysMore('iron', null)).toBe(1);
  });

  it('picks the nearest that pays more, skipping one that pays no more, however near', () => {
    const list = [at('near-plain', plain, still, [1, 0, 0]), at('far', needs, still, [6, 0, 2]), at('mid', plain, wants, [3, 0, -1])];
    expect(bestKnown('iron', list, from)).toMatchObject({ station: { stationId: 'mid' }, mul: PRICE.want, d: 3 });
    expect(bestKnown('iron', [list[0]], from)).toBe(null);
    expect(bestKnown('iron', [], from)).toBe(null);
  });

  it('breaks a tie of distance by the better price, then by id, the same whichever order they’re known in', () => {
    const better = at('z-both', needs, wants, [2, 0, 0]);
    const worse = at('a-need', needs, still, [0, 0, 2]);
    expect(bestKnown('iron', [worse, better], from).station.stationId).toBe('z-both');
    expect(bestKnown('iron', [better, worse], from).station.stationId).toBe('z-both');
    const one = at('b-need', needs, still, [2, 0, 0]);
    const two = at('a-need', needs, still, [0, 0, -2]);
    expect(bestKnown('iron', [one, two], from).station.stationId).toBe('a-need');
    expect(bestKnown('iron', [two, one], from).station.stationId).toBe('a-need');
  });

  it('puts a station in another pocket, or any with no ship’s place, after every one in reach', () => {
    const pocket = at('pocket', needs, wants, [0, 0, 0], 'curve');
    const here = at('here', plain, wants, [9, 0, 9]);
    expect(bestKnown('iron', [pocket, here], from).station.stationId).toBe('here');
    expect(bestKnown('iron', [pocket], from)).toMatchObject({ station: { stationId: 'pocket' }, d: Infinity });
    // (with no place of the ship's, all are as far: the better price, then the id)
    expect(bestKnown('iron', [here, pocket], null).station.stationId).toBe('pocket');
  });

  it('counts a station known twice once', () => {
    const s = at('dup', needs, still, [1, 0, 0]);
    expect(bestKnown('iron', [s, { ...s, sector: [0, 0, 0] }], from)).toMatchObject({ d: 1 });
  });
});

describe('the nearest station you know, with a live shortage', () => {
  const kind = (f) => Object.keys(STATION_TYPES).find((t) => f(STATION_TYPES[t]));
  const area = (f) => Object.keys(AREAS).find((a) => f(AREAS[a]));
  const plain = kind((t) => !t.needs.includes('cells') && !t.makes.includes('cells'));
  const still = area((a) => !a.wants.includes('cells') && !a.specialties.includes('cells'));
  const needs = kind((t) => t.needs.includes('cells'));
  const at = (stationId, type, sector) => ({ stationId, label: stationId, type, area: { id: still }, sector, pocket: null });
  const from = { sector: [0, 0, 0], pocket: null };

  it('counts a station short now, though it pays no more by its kind or its area, and says so', () => {
    const short = at('short', plain, [1, 0, 0]);
    const far = at('needs', needs, [5, 0, 0]);
    const live = (st) => (st.stationId === 'short' ? { mul: 1.35, until: 1000 } : null);
    expect(bestKnown('cells', [short, far], from)).toMatchObject({ station: { stationId: 'needs' } });
    expect(bestKnown('cells', [short, far], from, { liveOf: live })).toMatchObject({ station: { stationId: 'short' }, mul: 1.35, d: 1, short: { mul: 1.35, until: 1000 } });
  });

  it('counts a shortage that has run out as nothing: the pick as it was, with no word of it', () => {
    const short = at('short', plain, [1, 0, 0]);
    const far = at('needs', needs, [5, 0, 0]);
    // (trade.js's shortAt answers null once the fight's out: the live view of an expired one)
    const out = bestKnown('cells', [short, far], from, { liveOf: () => null });
    expect(out).toMatchObject({ station: { stationId: 'needs' }, mul: PRICE.need });
    expect(out.short).toBeUndefined();
    // (and a short station that pays more anyway carries both, the product of its need and the shortage)
    const both = bestKnown('cells', [at('both', needs, [2, 0, 0])], from, { liveOf: () => ({ mul: 1.35, until: 5 }) });
    expect(both.mul).toBeCloseTo(PRICE.need * 1.35);
  });
});
