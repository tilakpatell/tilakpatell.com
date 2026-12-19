import { describe, expect, it } from 'vitest';
import { jaggedPeakGeometry } from './mapPeaks';

describe('mapPeaks, the map’s broken mountains', () => {
  it('welds and smooths a peak: shared vertices, unit normals, still about two tall', () => {
    const { peak, cap } = jaggedPeakGeometry(2);
    for (const g of [peak, cap]) {
      expect(g.index).not.toBeNull();
      // (welded: each vertex serves several triangles, so fewer vertices than a corner a triangle)
      expect(g.attributes.position.count).toBeLessThan(g.index.count);
      const n = g.attributes.normal;
      for (let i = 0; i < n.count; i += 7) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
    }
    peak.computeBoundingBox();
    expect(peak.boundingBox.max.y).toBeGreaterThan(1.7);
    expect(peak.boundingBox.max.y).toBeLessThan(2.4);
  });

  it('makes each seed its own shape, and the same seed the same one', () => {
    const a = jaggedPeakGeometry(1).peak.attributes.position.array;
    const b = jaggedPeakGeometry(3).peak.attributes.position.array;
    const c = jaggedPeakGeometry(1).peak.attributes.position.array;
    expect([...a]).toEqual([...c]);
    expect([...a]).not.toEqual([...b]);
  });
});
