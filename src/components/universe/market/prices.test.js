import { describe, expect, it } from 'vitest';
import { GOODS } from './goods';
import { MARKET } from '../words';
import { PRICE, drift, haulOf, priceOf, yoursAt, yoursDown } from './prices';

const at = { sector: [12, 0, 3], pocket: null };
const base = { stationId: 'E:12,3:w10004', type: 'mining', area: { id: 'heroes' }, at, t: 1.7e12 };

describe('prices', () => {
  it('always asks more than it pays, at any clock, for any good', () => {
    for (let k = 0; k < 40; k++) {
      for (const good of Object.keys(GOODS)) {
        const p = priceOf({ ...base, good, t: 1.7e12 + k * 997 * 60000 });
        expect(p.buy, good).toBeGreaterThan(p.sell);
        expect(p.sell).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('gives the same price for the same station, good and clock', () => {
    expect(priceOf({ ...base, good: 'iron' })).toEqual(priceOf({ ...base, good: 'iron' }));
  });

  it('drifts by a quarter at most, slowly', () => {
    for (let k = 0; k < 100; k++) {
      const v = drift('s', 'food', k * 3600e3);
      expect(v).toBeGreaterThanOrEqual(1 - PRICE.drift - 1e-9);
      expect(v).toBeLessThanOrEqual(1 + PRICE.drift + 1e-9);
    }
    expect(Math.abs(drift('s', 'food', 0) - drift('s', 'food', 60e3))).toBeLessThan(0.01);
  });

  it('pays less after you sell ten, and recovers with time', () => {
    const fresh = priceOf({ ...base, good: 'food' }).sell;
    const after = priceOf({ ...base, good: 'food', yours: 10 }).sell;
    expect(after).toBeLessThan(fresh);
    expect(yoursAt({ n: 10, t: 0 }, PRICE.halfLife)).toBeCloseTo(5, 9);
    expect(yoursAt(null, 5)).toBe(0);
  });

  it('pays for a specialty hauled ten sectors twice what it fetches at home', () => {
    const home = priceOf({ ...base, good: 'vibranium', from: at }).sell;
    const far = priceOf({ ...base, area: { id: 'grave' }, good: 'vibranium', from: { sector: [2, 0, 3], pocket: null } }).sell;
    expect(far).toBeGreaterThanOrEqual(home * 2 * 1.9);
    expect(haulOf('iron', { sector: [0, 0, 0] }, at)).toBe(1);
    expect(haulOf('spice', { sector: [0, 0, 0], pocket: 'starwars' }, at)).toBe(PRICE.haulMost);
  });

  it('makes the Core’s exchange flat', () => {
    const core = { ...base, area: { id: 'core' }, type: 'industry' };
    expect(priceOf({ ...core, good: 'food', t: 0 })).toEqual(priceOf({ ...core, good: 'food', t: 5 * 3600e3 }));
  });

  it('knows no price for a good there isn’t', () => {
    expect(priceOf({ ...base, good: 'unobtainium' })).toBe(null);
  });
});

describe('your selling’s answer, read for a row', () => {
  it('says how far your selling has a price down, and when it’s back to full, by the half-life', () => {
    expect(yoursDown(0)).toBe(null);
    expect(yoursDown(-5)).toBe(null);
    // (a unit or two: under a share worth saying)
    expect(yoursDown(0.5)).toBe(null);
    const r = yoursDown(20);
    expect(r.down).toBeCloseTo(PRICE.step * 20, 10);
    // (back to within a hundredth of full: step × n halved till under 0.01)
    const minutes = (PRICE.halfLife * Math.log2((PRICE.step * 20) / 0.01)) / 60000;
    expect(r.back).toBe(Math.ceil(minutes));
    expect(yoursAt({ n: 20, t: 0 }, r.back * 60000) * PRICE.step).toBeLessThanOrEqual(0.01);
    expect(yoursAt({ n: 20, t: 0 }, (r.back - 1) * 60000) * PRICE.step).toBeGreaterThan(0.01);
    // (at the floor, never past it)
    expect(yoursDown(1000).down).toBeCloseTo(1 - PRICE.floor, 10);
    expect(MARKET.yoursDown(Math.round(r.down * 100), r.back)).toBe(`Down 30% from your selling here · back to full in ~${r.back} min`);
  });
});

