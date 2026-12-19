import { describe, expect, it } from 'vitest';
import { hull2d, inside, seatedOf } from './seated.mjs';

// a house 20 long (along its barrels, −z) and 10 wide, its shell 6 high, on a drum of radius 8 whose top is at y = 0
const house = [[-5, -10], [5, -10], [5, 10], [-5, 10], [0, 0]];
const drum = { at: [0, 0], radius: 8, top: 0 };

describe('a gun house seated on its drum', () => {
  it('takes the outline of a set of points, and knows what is inside it', () => {
    const h = hull2d(house);
    expect(h).toHaveLength(4);
    expect(inside(h, [0, 0])).toBe(true);
    expect(inside(h, [4.9, 9.9])).toBe(true);
    expect(inside(h, [5.1, 0])).toBe(false);
  });

  it('finds nothing of the drum showing when what stands on it is inside the shell and under its top', () => {
    const s = seatedOf({ outline: house, height: 6, rim: 0, drum, details: [[2, 1, 3], [-3, 2, 0]], yaws: [0, Math.PI / 4, Math.PI / 2] });
    expect(s.shows).toBe(0);
    expect(s.standOff).toBe(0);
  });

  it('counts a detail on the drum that stands outside the shell, or above it, at any of the house’s turns', () => {
    // 7 out along x: inside the drum, outside a 5-wide house laid along z, inside it once turned a quarter
    const s = seatedOf({ outline: house, height: 6, rim: 0, drum, details: [[7, 1, 0], [0, 9, 0]], yaws: [0, Math.PI / 2] });
    expect(s.shows).toBe(2);
  });

  it('says how far the rim stands off the drum’s top, and how far the shell overhangs its edge, as shares of the width', () => {
    const s = seatedOf({ outline: house, height: 6, rim: 0.5, drum, details: [], yaws: [0] });
    expect(s.standOff).toBeCloseTo(0.5 / 20, 9);
    // the corner at (5, 10) is √125 out: 11.18 − 8 over its width of 20
    expect(s.overhang).toBeCloseTo((Math.hypot(5, 10) - 8) / 20, 9);
  });
});
