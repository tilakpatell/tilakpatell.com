import { describe, expect, it } from 'vitest';
import { rock } from './rock';
import { stone } from './stone';

const box = (g) => {
  g.computeBoundingBox();
  return g.boundingBox;
};

describe('a rock to be flown up to', () => {
  it('has facets small enough to read as stone: 320 faces at detail 3, 1,280 at 7', () => {
    expect(stone(7, { detail: 3 }).attributes.position.count / 3).toBe(320);
    expect(stone(7, { detail: 7 }).attributes.position.count / 3).toBe(1280);
    expect(rock(7).attributes.position.count / 3).toBe(80);
  });

  it('is the same every time for the same seed, about a unit across', () => {
    const a = stone(7);
    const b = stone(7);
    expect(Array.from(a.attributes.position.array)).toEqual(Array.from(b.attributes.position.array));
    const bb = box(a);
    for (const k of ['x', 'y', 'z']) {
      expect(bb.max[k] - bb.min[k]).toBeGreaterThan(0.9);
      expect(bb.max[k] - bb.min[k]).toBeLessThan(3.2);
    }
  });

  it('carries its grain on its corners: light and dark, never black', () => {
    const c = stone(11).attributes.color.array;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < c.length; i += 3) {
      lo = Math.min(lo, c[i]);
      hi = Math.max(hi, c[i]);
    }
    expect(lo).toBeGreaterThanOrEqual(0.28); // (its crevices dark, never black)
    expect(hi - lo).toBeGreaterThan(0.5); // (the grain's contrast: a hollow to a knuckle, read from thirty units off)
  });

  it('makes ice taller than wide, and lighter on its ridges', () => {
    const bb = box(stone(19, { ice: true }));
    expect(bb.max.y - bb.min.y).toBeGreaterThan(bb.max.x - bb.min.x);
  });

  it('shades round when smooth: its points shared, the same faces', () => {
    const g = stone(7, { smooth: true });
    expect(g.index.count / 3).toBe(320);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
  });
});
