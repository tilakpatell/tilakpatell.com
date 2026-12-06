import { describe, expect, it } from 'vitest';
import { islandRockGeometry } from './islandrock';

describe('the island’s stone', () => {
  it('shares the seam and tip so light crosses them without a hard edge', () => {
    const ring = 72;
    const rings = 18;
    const g = islandRockGeometry(30, { low: true });
    const { position, normal, color } = g.attributes;
    expect(position.count).toBe(ring * rings + 1);
    expect(new Set(g.index.array).size).toBe(position.count);
    expect(Array.from(g.index.array.slice(6 * (ring - 1), 6 * ring))).toEqual([ring - 1, 0, ring * 2 - 1, 0, ring, ring * 2 - 1]);
    expect(position.getY(position.count - 1)).toBe(-34);
    expect(normal.getX(0)).toBeGreaterThan(0.5);
    expect(normal.getY(position.count - 1)).toBeLessThan(-0.5);
    expect(color.count).toBe(position.count);
  });

  it('costs less than the old 96 by 24 rock on low and adds silhouette detail on higher tiers', () => {
    const low = islandRockGeometry(30, { low: true });
    const full = islandRockGeometry(30);
    const oldTriangleCount = 96 * (2 * 24 - 1);
    expect(low.index.count / 3).toBeLessThan(oldTriangleCount);
    expect(full.index.count).toBeGreaterThan(low.index.count);
  });
});
