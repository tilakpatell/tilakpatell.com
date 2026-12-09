import { describe, expect, it } from 'vitest';
import { BUBBLE_PALETTES, bubbles } from './bubbles';
import { CURVE_EDGE } from './places';

const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

describe('the walled-off realities on the Curve', () => {
  const list = bubbles();
  it('is forty-two of them', () => expect(list).toHaveLength(42));
  it('puts each on the wall, its way out a unit long', () => {
    for (const b of list) {
      expect(Math.hypot(...b.dir)).toBeCloseTo(1, 9);
      expect(Math.hypot(...b.at)).toBeCloseTo(CURVE_EDGE, 6);
    }
  });
  it('keeps their discs apart', () => {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) expect(angle(list[i].dir, list[j].dir)).toBeGreaterThan((list[i].size + list[j].size) / CURVE_EDGE);
  });
  it('gives each a palette of the show’s', () => {
    for (const b of list) expect(BUBBLE_PALETTES[b.palette]).toBeDefined();
    expect(new Set(list.map((b) => b.palette)).size).toBe(BUBBLE_PALETTES.length);
  });
  it('is the same every time', () => expect(bubbles()).toEqual(list));
});
