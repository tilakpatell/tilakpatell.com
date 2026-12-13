import { describe, expect, it } from 'vitest';
import { BLOCK, DIP, GUTTER, LEAST, gutter, rise, split, through } from './binding';

describe('the binding', () => {
  it('shares one block between the halves, whatever page is open', () => {
    for (const f of [0, 0.2, 0.5, 0.93, 1]) {
      const [l, r] = split(f);
      expect(l + r).toBeCloseTo(BLOCK, 12);
      expect(l).toBeGreaterThanOrEqual(LEAST - 1e-12);
      expect(r).toBeGreaterThanOrEqual(LEAST - 1e-12);
    }
  });

  it('puts the pages on the right at the start and on the left at the end', () => {
    expect(split(0)[0]).toBeCloseTo(LEAST, 12);
    expect(split(1)[1]).toBeCloseTo(LEAST, 12);
    expect(split(0.5)[0]).toBeCloseTo(BLOCK / 2, 12);
  });

  it('grows the left side as the book is read, and holds past the ends', () => {
    expect(split(0.3)[0]).toBeLessThan(split(0.6)[0]);
    expect(split(-1)).toEqual(split(0));
    expect(split(2)).toEqual(split(1));
  });

  it('curves the page into the gutter and lies flat beyond it', () => {
    expect(gutter(0)).toBeCloseTo(DIP, 12);
    expect(gutter(GUTTER)).toBe(0);
    expect(gutter(0.2)).toBe(0);
    expect(gutter(-0.01)).toBeCloseTo(gutter(0.01), 12);
    // falling toward the spine, never past the dip
    let last = -1;
    for (let x = GUTTER; x >= 0; x -= GUTTER / 20) {
      const y = gutter(x);
      expect(y).toBeGreaterThanOrEqual(last);
      expect(y).toBeLessThanOrEqual(DIP + 1e-12);
      last = y;
    }
  });

  it('meets the flat with no kink', () => {
    const e = 1e-6;
    expect((gutter(GUTTER - e) - gutter(GUTTER)) / e).toBeLessThan(1e-3);
  });

  it('meets both pages level in the gutter, the halves rising and falling equally to their fore edges', () => {
    for (const f of [0, 0.3, 0.5, 1]) {
      const [l, r] = split(f);
      expect(rise(l) + rise(r)).toBeCloseTo(0, 12);
      // (the gutter's height, half the block, and the rise: the half's own thickness at its fore edge)
      expect(BLOCK / 2 + rise(l)).toBeCloseTo(l, 12);
    }
    expect(rise(BLOCK / 2)).toBe(0);
    expect(rise(split(0)[1])).toBeGreaterThan(0);
  });

  it('says how far through the book a place is', () => {
    expect(through(0, 16)).toBe(0);
    expect(through(8, 16)).toBe(0.5);
    expect(through(20, 16)).toBe(1);
    expect(through(3, 0)).toBe(0);
  });
});
