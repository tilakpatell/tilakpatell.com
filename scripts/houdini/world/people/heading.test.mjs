import { describe, expect, it } from 'vitest';
import { mainAxisDeg, yawFor } from './heading.mjs';

// points on a line through the origin at `deg` from +X toward +Z, with a little width
const along = (deg, n = 200, len = 2, wide = 0.1) => {
  const a = (deg * Math.PI) / 180;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1) - 0.5) * len;
    const s = ((i % 7) / 6 - 0.5) * wide;
    out.push([t * Math.cos(a) - s * Math.sin(a), t * Math.sin(a) + s * Math.cos(a)]);
  }
  return out;
};

describe('heading', () => {
  it('finds the long axis of a footprint, as an angle from +X toward +Z in (-90, 90]', () => {
    expect(mainAxisDeg(along(0))).toBeCloseTo(0, 0);
    expect(mainAxisDeg(along(30))).toBeCloseTo(30, 0);
    expect(mainAxisDeg(along(-40))).toBeCloseTo(-40, 0);
    expect(Math.abs(mainAxisDeg(along(90)))).toBeCloseTo(90, 0);
  });

  it('turns an animal so its length lies along Z, and a person so its arms lie along X', () => {
    // three.js's yaw about +Y turns +X toward −Z; a turn of θ moves an axis at φ (from +X toward +Z) to φ − θ
    expect(yawFor(along(0), 'creature')).toBeCloseTo(-90, 0);
    expect(yawFor(along(90), 'creature') % 180).toBeCloseTo(0, 0);
    expect(yawFor(along(30), 'humanoid')).toBeCloseTo(30, 0);
    expect(yawFor(along(-25), 'humanoid')).toBeCloseTo(-25, 0);
  });

  it('turns by the smallest angle that aligns, never more than 90 degrees', () => {
    for (const d of [-80, -45, -10, 0, 10, 45, 80]) {
      expect(Math.abs(yawFor(along(d), 'creature'))).toBeLessThanOrEqual(90);
      expect(Math.abs(yawFor(along(d), 'humanoid'))).toBeLessThanOrEqual(90);
    }
  });
});
