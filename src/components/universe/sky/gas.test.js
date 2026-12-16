import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { REGION_SPAN, gasNear } from '../../../lib/space/gas';
import { GAS_MOST, gasFor, gasSize, WITHIN, withinOf } from './gas';
import { HEART } from './place';

// a place with gas in sight: the nearest body to a point a region out, and a spot outside it
const body = gasNear([REGION_SPAN, 0, REGION_SPAN], 1)[0];
const outside = [body.at[0] - body.r - 60000, body.at[1], body.at[2]];

describe('the gas as it lies from a place', () => {
  it('is the same every time, on any machine', () => {
    expect(gasFor(outside)).toEqual(gasFor([...outside]));
    expect(gasFor(outside).bodies.length).toBeGreaterThan(0);
  });

  it('keeps its key over a little way and changes it over a long one', () => {
    const a = gasFor(outside);
    // (a step is never under 2,000: a few hundred units is the same sky, unless it straddles a step)
    const snapped = a.key.split(':')[1].split(',').map(Number);
    expect(gasFor([snapped[0] + 400, snapped[1], snapped[2] - 400]).key).toBe(a.key);
    expect(gasFor([outside[0] + 15000, outside[1], outside[2]]).key).not.toBe(a.key);
  });

  it('steps finer in thick gas than in the open', () => {
    const step = (p) => Number(gasFor(p).key.split(':')[0]);
    expect(step([body.at[0] - body.r - 20000, body.at[1], body.at[2]])).toBe(2000);
    expect(step(outside)).toBeLessThan(step([0, 0, 0]));
    expect(step([0, 0, 0])).toBeLessThanOrEqual(12000);
  });

  it('writes a body round the place, in sectors, nearest first', () => {
    const { bodies } = gasFor(outside);
    const first = bodies[0];
    expect(first.seed).toBe(body.seed);
    expect(first.centre[0]).toBeGreaterThan(0); // (it lies east of the spot)
    expect(first.centre[0]).toBeCloseTo((body.r + 60000) / SECTOR, 1);
    expect(first.r).toBeCloseTo(body.r / SECTOR, 6);
    const near = bodies.map((b) => Math.hypot(...b.centre) - b.r);
    expect(near).toEqual([...near].sort((a, b) => a - b));
    for (const b of bodies) {
      expect(b.colours).toHaveLength(3);
      expect(['cloud', 'shell', 'nursery']).toContain(b.form);
      expect(b.glow).toBeGreaterThan(0);
    }
  });

  it('never has more than the most, and is finite at the heart, high off the plane and from nonsense', () => {
    for (const p of [HEART, [0, 500000, 0], [REGION_SPAN * 40, 0, -REGION_SPAN * 17], [NaN, undefined, Infinity], null]) {
      const g = gasFor(p);
      expect(g.bodies.length).toBeLessThanOrEqual(GAS_MOST);
      expect(typeof g.key).toBe('string');
      for (const b of g.bodies) for (const v of [...b.centre, b.r, b.fine, b.dust, b.glow]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('lets far gas fade before it stops counting', () => {
    const far = [body.at[0] - REGION_SPAN * 2.2, body.at[1], body.at[2]];
    const seen = gasFor(far).bodies.find((b) => b.seed === body.seed);
    if (seen) expect(seen.glow).toBeLessThan(body.glow * 0.6);
    const gone = gasFor([body.at[0] - REGION_SPAN * 2.9, body.at[1], body.at[2]]).bodies.find((b) => b.seed === body.seed);
    expect(gone).toBeUndefined();
  });

  it('sizes its cube by the tier', () => {
    expect([gasSize({ level: 'ultra' }), gasSize({ level: 'high' }), gasSize({ level: 'mid' }), gasSize({ level: 'low' }), gasSize({ small: true, level: 'high' }), gasSize()]).toEqual([768, 576, 384, 192, 192, 384]);
  });
});

describe('a body of gas from inside itself', () => {
  it('gives all of its glow from outside, its least from inside, eased across its edge and never back', () => {
    const r = 1000;
    expect(withinOf(WITHIN.to * r, r)).toBe(1);
    expect(withinOf(5 * r, r)).toBe(1);
    expect(withinOf(0, r)).toBeCloseTo(WITHIN.least, 9);
    expect(withinOf(WITHIN.from * r, r)).toBeCloseTo(WITHIN.least, 9);
    let last = 0;
    for (let d = 0; d <= 2 * r; d += 10) {
      const k = withinOf(d, r);
      expect(k).toBeGreaterThanOrEqual(WITHIN.least - 1e-12);
      expect(k).toBeLessThanOrEqual(1);
      expect(k).toBeGreaterThanOrEqual(last - 1e-12);
      last = k;
    }
  });

  it('has the numbers proofs/Proofs/SkyGas.lean asks of it', () => {
    expect(WITHIN.least).toBeGreaterThanOrEqual(0);
    expect(WITHIN.least).toBeLessThanOrEqual(1);
    expect(WITHIN.from).toBeLessThan(WITHIN.to);
  });
});
