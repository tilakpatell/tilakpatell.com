import { describe, expect, it } from 'vitest';
import { onSide, ringSolids, ringWalls } from './plan';

const kitOf = () => {
  const boxes = [];
  const added = [];
  return { boxes, added, box: (...a) => boxes.push(a), add: (...a) => added.push(a) };
};

describe('a ring of walls', () => {
  it('gives every side, facing the middle, and leaves openings where asked', () => {
    const kit = kitOf();
    const sides = ringWalls(kit, { r: 9, n: 8, h: 7, open: { 2: { w: 2, sill: 0.5, head: 5 }, 5: { none: true, head: 3 } } });
    expect(sides).toHaveLength(8);
    for (const s of sides) expect(Math.hypot(...s.at)).toBeCloseTo(9, 5);
    // (an opening is two piers, a sill, the arch’s slab and the wall over its head)
    expect(kit.added).toHaveLength(1);
    expect(kit.boxes).toHaveLength(6 + 4 + 1);
    // (a point a metre in from a side’s face is nearer the middle)
    expect(Math.hypot(...onSide(sides[0], 0, -1))).toBeCloseTo(8, 5);
  });

  it('stands round any middle', () => {
    const sides = ringWalls(kitOf(), { r: 2, n: 12, h: 2, at: [5, -3] });
    for (const s of sides) expect(Math.hypot(s.at[0] - 5, s.at[1] + 3)).toBeCloseTo(2, 5);
  });

  it('keeps the walk off the wall but out of nobody’s way through a gap', () => {
    const solids = ringSolids({ r: 6, gaps: [[0, 0.3]] });
    for (const c of solids) expect(Math.hypot(...c.at) - c.r).toBeGreaterThan(5.9);
    expect(solids.some((c) => Math.abs(Math.atan2(c.at[0], c.at[1])) < 0.29)).toBe(false);
    expect(solids.every((c) => c.bare)).toBe(true);
  });
});
