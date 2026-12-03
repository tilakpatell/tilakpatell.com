import { describe, expect, it } from 'vitest';
import { hueAt, tintAt, tintColours } from './tint';

describe('the low tier’s baked tint', () => {
  it('is the same for the same place, and stays within its amplitude', () => {
    expect(tintAt(3.2, 1.1, -7)).toBe(tintAt(3.2, 1.1, -7));
    for (let i = 0; i < 200; i++) {
      const v = tintAt(i * 0.37, (i % 7) * 0.5, -i * 0.21, { amp: 0.14 });
      expect(v).toBeGreaterThanOrEqual(0.86 - 1e-9);
      expect(v).toBeLessThanOrEqual(1.14 + 1e-9);
      const h = hueAt(i * 0.37, 0, i);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
    }
  });

  it('varies over a few metres, so a wall is not one colour', () => {
    const seen = Array.from({ length: 40 }, (_, i) => tintAt(i, 2, 0));
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.08);
  });

  it('darkens a wall toward its foot, and not a floor', () => {
    const pos = [0, 0, 0, 0, 3, 0];
    const wall = tintColours(pos, [1, 0, 0, 1, 0, 0], { amp: 0, foot: 0.25 });
    const floor = tintColours(pos, [0, 1, 0, 0, 1, 0], { amp: 0, foot: 0.25 });
    // (amp 0: only the hue and the foot are left; the foot is a quarter darker than the top, the floor is not)
    expect(wall[1] / hueGreen(0, 0, 0)).toBeCloseTo(0.75, 5);
    expect(wall[4] / hueGreen(0, 3, 0)).toBeCloseTo(1, 5);
    expect(floor[1] / hueGreen(0, 0, 0)).toBeCloseTo(1, 5);
  });

  it('gives three channels a vertex', () => {
    expect(tintColours(new Float32Array(9), new Float32Array(9)).length).toBe(9);
  });
});

// (the green channel’s hue at a place: the cool and warm greens mixed, as tint.js mixes them)
const hueGreen = (x, y, z) => 0.99 + (1.0 - 0.99) * hueAt(x, y, z);
