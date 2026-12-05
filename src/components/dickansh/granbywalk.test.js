import { describe, expect, it } from 'vitest';
import { clearTo } from './granbywalk';

// a room's worth of world: one wall across the way, z −5 to −4
const walk = { bounds: { x0: -50, x1: 50, z0: -50, z1: 50 }, solids: [{ box: [-3, 3, -5, -4], y0: 0, y1: 3 }], floors: [], ramps: [] };
const head = [0, 1.66, 0];

describe('the camera behind a walker at Granby Ct', () => {
  it('stands all the way back with nothing in the way', () => {
    expect(clearTo(head, [0, 2.4, 3.4], walk)).toBe(1);
  });

  it('comes in short of a wall rather than through it', () => {
    const k = clearTo(head, [0, 2.4, -8], walk);
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(4 / 8);
  });

  it('goes over a wall that stops below it', () => {
    const low = { ...walk, solids: [{ box: [-3, 3, -5, -4], y0: 0, y1: 0.8 }] };
    expect(clearTo(head, [0, 2.4, -8], low)).toBe(1);
  });
});
